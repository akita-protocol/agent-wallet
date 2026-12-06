import { z } from 'zod'
import { PayPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'
import { PayLimitsResolver } from './pay-limits.js'

export class PayActionProvider extends ActionProvider {
  readonly name = 'pay'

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
        name: 'send_payment',
        description:
          'Send ALGO or an ASA (Algorand Standard Asset) from the agent escrow to one or more recipients. ' +
          'Amounts are in base units (microALGO for ALGO, smallest unit for ASAs). ' +
          'Use asset ID 0 for ALGO payments.',
        inputSchema: z.object({
          payments: z
            .array(
              z.object({
                receiver: z
                  .string()
                  .describe('The Algorand address of the recipient'),
                amount: z.coerce
                  .bigint()
                  .describe('Amount to send in base units'),
                asset: z.coerce
                  .bigint()
                  .describe('Asset ID to send. Use 0 for ALGO.'),
              }),
            )
            .min(1)
            .describe('Array of payments to send'),
          fundsRequest: z
            .array(
              z.object({
                asset: z.coerce.bigint().describe('Asset ID to request'),
                amount: z.coerce.bigint().describe('Amount to request in base units'),
              }),
            )
            .optional()
            .describe(
              'Request funds from the wallet allowance into the escrow before spending. ' +
              'Only needed when the escrow balance is insufficient. ' +
              'Each entry specifies an asset and amount to draw from the allowance.',
            ),
        }),
        execute: async (args) => {
          const { payments, fundsRequest } = args as {
            payments: Array<{
              receiver: string
              amount: bigint
              asset: bigint
            }>
            fundsRequest?: Array<{ asset: bigint; amount: bigint }>
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          // A Pay grant limited by a merkle policy needs proofs for each payment.
          const limits = await this.payLimits!.forGrant({
            wallet: this.agentKit.wallet.appId,
            caller: agentAddress,
            escrow: this.agentKit.escrowName,
          })

          const payCall = this.payPlugin!.pay({
            sender: agentAddress,
            signer: agentSigner,
            payments,
            ...(limits ? { limits } : {}),
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [payCall],
            ...(fundsRequest ? { fundsRequest } : {}),
          })

          const summary = payments
            .map(
              (p) =>
                `${p.amount} of asset ${p.asset} to ${p.receiver}`,
            )
            .join(', ')

          return JSON.stringify({
            summary: `Sent ${summary}`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
