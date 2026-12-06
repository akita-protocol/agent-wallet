import { z } from 'zod'
import { SubscriptionsPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'

export class SubscriptionsActionProvider extends ActionProvider {
  readonly name = 'subscriptions'

  private plugin: SubscriptionsPluginSDK | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.plugin = new SubscriptionsPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.subscriptionsPlugin },
      algorand: agentKit.algorand,
    })
  }

  getActions(): Action[] {
    return [
      {
        name: 'subscribe',
        description:
          'Subscribe to a service. Requires the recipient address, payment amount, and interval.',
        inputSchema: z.object({
          recipient: z.string().describe('Address of the service provider'),
          amount: z.coerce.bigint().describe('Payment amount per interval in base units'),
          interval: z.coerce.bigint().describe('Payment interval in seconds'),
        }),
        execute: async (args) => {
          const { recipient, amount, interval } = args as {
            recipient: string; amount: bigint; interval: bigint
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.subscribe({
            sender: agentAddress,
            signer: agentSigner,
            recipient,
            amount,
            interval,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Subscribed to service from ${recipient}`,
            txIds: result.txIds,
          })
        },
      },
      {
        name: 'trigger_payment',
        description:
          'Trigger a payment for a subscription (used for managing recurring subscriptions).',
        inputSchema: z.object({
          address: z.string().describe('Address of the service provider'),
          id: z.coerce.bigint().describe('The subscription ID'),
        }),
        execute: async (args) => {
          const { address, id } = args as {
            address: string; id: bigint
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.triggerPayment({
            sender: agentAddress,
            signer: agentSigner,
            address,
            id,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Triggered payment for subscription ${id}`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
