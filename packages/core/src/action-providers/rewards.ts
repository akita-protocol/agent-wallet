import { z } from 'zod'
import { RewardsPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'

export class RewardsActionProvider extends ActionProvider {
  readonly name = 'rewards'

  private plugin: RewardsPluginSDK | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.plugin = new RewardsPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.rewardsPlugin },
      algorand: agentKit.algorand,
    })
  }

  getActions(): Action[] {
    return [
      {
        name: 'claim_rewards',
        description:
          'Claim pending rewards. Specify reward IDs and amounts to claim. ' +
          `Maximum ${RewardsPluginSDK.getMaxClaimsPerTransaction()} claims per transaction.`,
        inputSchema: z.object({
          rewards: z
            .array(
              z.object({
                rewardId: z.coerce.bigint().describe('The reward ID to claim'),
                amount: z.coerce.bigint().describe('Amount to claim'),
              }),
            )
            .min(1)
            .describe('Array of rewards to claim'),
        }),
        execute: async (args) => {
          const { rewards } = args as {
            rewards: Array<{ rewardId: bigint; amount: bigint }>
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.claimRewards({
            sender: agentAddress,
            signer: agentSigner,
            rewards: rewards.map((r) => [r.rewardId, r.amount]),
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Claimed ${rewards.length} reward(s)`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
