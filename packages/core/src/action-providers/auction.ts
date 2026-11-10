import { z } from 'zod'
import { AuctionPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'

export class AuctionActionProvider extends ActionProvider {
  readonly name = 'auction'

  private plugin: AuctionPluginSDK | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.plugin = new AuctionPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.auctionPlugin },
      algorand: agentKit.algorand,
    })
  }

  getActions(): Action[] {
    return [
      {
        name: 'place_bid',
        description: 'Place a bid on an active auction.',
        inputSchema: z.object({
          appId: z.coerce.bigint().describe('The auction app ID to bid on'),
          amount: z.coerce.bigint().describe('Bid amount in base units'),
          args: z.array(z.string()).default([]).describe('Gate proofs as hex strings'),
          marketplace: z.string().default('').describe('Marketplace address'),
        }),
        execute: async (args) => {
          const { appId, amount, args: proofs, marketplace } = args as {
            appId: bigint; amount: bigint; args: string[]; marketplace: string
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.bid({
            sender: agentAddress,
            signer: agentSigner,
            appId,
            amount,
            args: proofs.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
            marketplace: marketplace || agentAddress,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Placed bid of ${amount} on auction ${appId}`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
