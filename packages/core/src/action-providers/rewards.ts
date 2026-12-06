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
          'Claim the escrow\'s allocations from one or more reward disbursements. ' +
          'Each claim names the disbursement ID and the asset it pays out (0 for ALGO). ' +
          'Keep each call to a few claims; split long lists across calls.',
        inputSchema: z.object({
          rewards: z
            .array(
              z.object({
                rewardId: z.coerce.bigint().describe('The disbursement ID to claim from'),
                asset: z.coerce.bigint().describe('The asset the disbursement pays out (0 for ALGO)'),
              }),
            )
            .min(1)
            .describe('Array of rewards to claim'),
        }),
        execute: async (args) => {
          const { rewards } = args as {
            rewards: Array<{ rewardId: bigint; asset: bigint }>
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.claimRewards({
            sender: agentAddress,
            signer: agentSigner,
            rewards: rewards.map((r) => [r.rewardId, r.asset] as [bigint, bigint]),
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
