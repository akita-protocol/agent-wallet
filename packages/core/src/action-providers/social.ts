import { z } from 'zod'
import { SocialPluginSDK } from '@akita-protocol/sdk/wallet'
import { ActionProvider, type Action } from './types.js'

export class SocialActionProvider extends ActionProvider {
  readonly name = 'social'

  private plugin: SocialPluginSDK | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.plugin = new SocialPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.socialPlugin },
      algorand: agentKit.algorand,
    })
  }

  getActions(): Action[] {
    return [
      {
        name: 'create_post',
        description:
          'Create a new social post. Requires a content identifier (IPFS CID) and metadata.',
        inputSchema: z.object({
          timestamp: z.coerce.bigint().describe('Post timestamp'),
          nonce: z.string().describe('24-byte nonce as hex string'),
          cid: z.string().describe('36-byte content identifier (IPFS CID) as hex string'),
          gateId: z.coerce.bigint().default(0n).describe('Gate ID for gated posts (0 for ungated)'),
          usePayWall: z.boolean().default(false).describe('Whether to use a paywall'),
          payWallId: z.coerce.bigint().default(0n).describe('Paywall ID (0 if not using paywall)'),
          creatorFlags: z.coerce.bigint().default(0n).describe('Creator-set content flags (0 for none)'),
        }),
        execute: async (args) => {
          const { timestamp, nonce, cid, gateId, usePayWall, payWallId, creatorFlags } = args as {
            timestamp: bigint; nonce: string; cid: string
            gateId: bigint; usePayWall: boolean; payWallId: bigint; creatorFlags: bigint
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.post({
            sender: agentAddress,
            signer: agentSigner,
            timestamp,
            nonce: new Uint8Array(Buffer.from(nonce, 'hex')),
            cid: new Uint8Array(Buffer.from(cid, 'hex')),
            gateId,
            usePayWall,
            payWallId,
            creatorFlags,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: 'Created social post',
            txIds: result.txIds,
          })
        },
      },
      {
        name: 'follow_user',
        description: 'Follow another user on the social platform.',
        inputSchema: z.object({
          address: z.string().describe('Algorand address of the user to follow'),
        }),
        execute: async (args) => {
          const { address } = args as { address: string }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.follow({
            sender: agentAddress,
            signer: agentSigner,
            address,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Followed user ${address}`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
