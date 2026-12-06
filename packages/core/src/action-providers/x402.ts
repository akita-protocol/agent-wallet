import { z } from 'zod'
import { bytesToBase64, type Transaction, type TransactionSigner } from 'algosdk'
import { PayPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'
import { PayLimitsResolver } from './pay-limits.js'
import { buildNetworkId, x402Fetch } from '../x402/client.js'
import type { PaymentRequirements, PaymentHeader } from '../x402/types.js'

type PreparedGroup = {
  transactions: Transaction[]
  signers: TransactionSigner[]
}

/** Signs every transaction in a prepared group, calling each distinct signer once. */
async function signPreparedGroup(group: PreparedGroup | undefined): Promise<Uint8Array[]> {
  if (!group) throw new Error('The wallet built no transaction group for this payment')
  const bySigner = new Map<TransactionSigner, number[]>()
  group.signers.forEach((signer, i) => {
    const indexes = bySigner.get(signer)
    if (indexes) indexes.push(i)
    else bySigner.set(signer, [i])
  })
  const signed: Uint8Array[] = new Array(group.transactions.length)
  for (const [signer, indexes] of bySigner) {
    const parts = await signer(group.transactions, indexes)
    indexes.forEach((txnIndex, j) => {
      signed[txnIndex] = parts[j]
    })
  }
  return signed
}

export class X402ActionProvider extends ActionProvider {
  readonly name = 'x402'

  private payPlugin: PayPluginSDK | null = null
  private payLimits: PayLimitsResolver | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.payPlugin = new PayPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.payPlugin },
      algorand: agentKit.algorand,
    })
    this.payLimits = new PayLimitsResolver(this.payPlugin)
  }

  getActions(): Action[] {
    return [
      {
        name: 'x402_fetch',
        description:
          'Fetch a URL that may require x402 payment. If the server responds with HTTP 402, ' +
          'automatically constructs and signs an Algorand payment from the agent escrow using ' +
          'the pay plugin. The escrow must have sufficient ASA balance — use send_payment with ' +
          'fundsRequest to draw from the allowance if needed.',
        inputSchema: z.object({
          url: z.string().describe('The URL to fetch'),
          method: z
            .string()
            .default('GET')
            .describe('HTTP method (GET, POST, PUT, DELETE, etc.)'),
          headers: z
            .record(z.string())
            .optional()
            .describe('Additional HTTP request headers as key-value pairs'),
          body: z
            .string()
            .optional()
            .describe('Request body for POST/PUT requests'),
          fundsRequest: z
            .array(
              z.object({
                asset: z.coerce.bigint().describe('Asset ID to request'),
                amount: z.coerce
                  .bigint()
                  .describe('Amount to request in base units'),
              }),
            )
            .optional()
            .describe(
              'Request funds from the wallet allowance into the escrow before the x402 payment. ' +
                'Only needed when the escrow balance is insufficient.',
            ),
        }),
        execute: async (args) => {
          const { url, method, headers, body, fundsRequest } = args as {
            url: string
            method: string
            headers?: Record<string, string>
            body?: string
            fundsRequest?: Array<{ asset: bigint; amount: bigint }>
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          // Get network ID for matching requirements
          const suggestedParams =
            await this.agentKit.algorand.getSuggestedParams()
          if (!suggestedParams.genesisHash) {
            throw new Error('Cannot determine network: no genesis hash')
          }
          const ourNetwork = buildNetworkId(suggestedParams.genesisHash)

          // Payment builder: uses the pay plugin via wallet.build.usePlugin
          const paymentBuilder = async (
            requirements: PaymentRequirements,
          ): Promise<PaymentHeader> => {
            // A Pay grant limited by a merkle policy needs proofs for each payment.
            const limits = await this.payLimits!.forGrant({
              wallet: this.agentKit.wallet.appId,
              caller: agentAddress,
              escrow: this.agentKit.escrowName,
            })

            const payCall = this.payPlugin!.pay({
              sender: agentAddress,
              signer: agentSigner,
              ...(limits ? { limits } : {}),
              payments: [
                {
                  receiver: requirements.payTo,
                  amount: BigInt(requirements.amount),
                  asset: BigInt(requirements.asset),
                },
              ],
            })

            const buildResult = await this.agentKit.wallet.build.usePlugin({
              sender: agentAddress,
              signer: agentSigner,
              escrow: this.agentKit.escrowName,
              calls: [payCall],
              lease: `x402:${Date.now()}`,
              ...(fundsRequest ? { fundsRequest } : {}),
            })

            // Sign the first validity window without sending it: the server submits the group.
            const signedTxns = await signPreparedGroup(buildResult.windows[0])

            return {
              x402Version: 2,
              scheme: requirements.scheme,
              network: requirements.network,
              payload: {
                paymentGroup: signedTxns.map((txn) => bytesToBase64(txn)),
                paymentIndex: 0,
              },
            }
          }

          const result = await x402Fetch(ourNetwork, paymentBuilder, url, {
            method,
            ...(headers ? { headers } : {}),
            ...(body ? { body } : {}),
          })

          return JSON.stringify({
            summary: result.payment
              ? `Paid ${result.payment.amount} of asset ${result.payment.asset} to ${result.payment.payTo} and received HTTP ${result.status}`
              : `Received HTTP ${result.status} (no payment required)`,
            status: result.status,
            body: result.body,
            ...(result.payment
              ? {
                  paymentAmount: result.payment.amount,
                  paymentAsset: result.payment.asset,
                  paymentNetwork: result.payment.network,
                }
              : {}),
          })
        },
      },
    ]
  }
}
