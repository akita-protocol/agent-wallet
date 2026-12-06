import { z } from 'zod'
import { HyperSwapPluginSDK } from '@akita-protocol/sdk/wallet'
import { hyperSwapParticipantTree, hyperSwapTradeTree, type HyperSwapLeaf } from '@akita-protocol/sdk/hyper-swap'
import { ActionProvider, type Action } from './types.js'

const tradeLeg = z.object({
  from: z.string().describe('Address that sends'),
  receiver: z.string().describe('Address that receives'),
  asset: z.coerce.bigint().describe('Asset ID (0 for ALGO)'),
  amount: z.coerce.bigint().describe('Amount in base units'),
})

export class SwapActionProvider extends ActionProvider {
  readonly name = 'swap'

  private plugin: HyperSwapPluginSDK | null = null

  override async initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void> {
    await super.initialize(agentKit)
    this.plugin = new HyperSwapPluginSDK({
      factoryParams: { appId: agentKit.networkAppIds?.hyperSwapPlugin },
      algorand: agentKit.algorand,
    })
  }

  getActions(): Action[] {
    return [
      {
        name: 'create_swap',
        description:
          'Create a HyperSwap offer: an atomic multi-party trade. List every trade leg and every ' +
          'participant in order; the merkle roots are computed from these lists. Share the same ' +
          'lists and expiration with the other participants, because they need them to accept.',
        inputSchema: z.object({
          trades: z.array(tradeLeg).min(1).describe('Every trade leg, in order'),
          participants: z
            .array(z.string())
            .min(1)
            .describe('Every participant address, in order (each must accept before escrow completes)'),
          expiration: z.coerce
            .bigint()
            .describe('When the offer expires, in chain seconds (unix time), at most 30 days ahead'),
        }),
        execute: async (args) => {
          const { trades, participants, expiration } = args as {
            trades: HyperSwapLeaf[]; participants: string[]; expiration: bigint
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.offer({
            sender: agentAddress,
            signer: agentSigner,
            root: hyperSwapTradeTree(trades).root,
            leaves: BigInt(trades.length),
            participantsRoot: hyperSwapParticipantTree(participants).root,
            participantLeaves: BigInt(participants.length),
            expiration,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Created swap offer with ${trades.length} trade(s) and ${participants.length} participant(s)`,
            txIds: result.txIds,
          })
        },
      },
      {
        name: 'accept_swap',
        description:
          'Accept a HyperSwap offer as a participant. Pass the exact trade and participant lists and ' +
          'the expiration the offeror shared; the contract refuses the accept unless they match the offer.',
        inputSchema: z.object({
          id: z.coerce.bigint().describe('The swap ID to accept'),
          trades: z.array(tradeLeg).min(1).describe('The offer\'s full trade list, in order'),
          participants: z.array(z.string()).min(1).describe('The offer\'s full participant list, in order'),
          expiration: z.coerce.bigint().describe('The offer\'s expiration, in chain seconds'),
        }),
        execute: async (args) => {
          const { id, trades, participants, expiration } = args as {
            id: bigint; trades: HyperSwapLeaf[]; participants: string[]; expiration: bigint
          }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          // The escrow's spending account is the participant, so prove that address is in the list.
          const spendingAddress = await this.agentKit.getSpendingAddress()
          const index = participants.indexOf(spendingAddress)
          if (index < 0) {
            throw new Error(`This escrow's address ${spendingAddress} is not in the participant list`)
          }

          const call = this.plugin!.accept({
            sender: agentAddress,
            signer: agentSigner,
            id,
            proof: hyperSwapParticipantTree(participants).getProof(index),
            leaves: trades,
            participants,
            expiration,
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Accepted swap ${id}`,
            txIds: result.txIds,
          })
        },
      },
      {
        name: 'cancel_swap',
        description: 'Cancel a swap offer you created or accepted, before it completes.',
        inputSchema: z.object({
          id: z.coerce.bigint().describe('The swap ID to cancel'),
          proof: z.array(z.string()).default([]).describe('Merkle proofs as hex strings'),
        }),
        execute: async (args) => {
          const { id, proof } = args as { id: bigint; proof: string[] }

          const agentAddress = await this.agentKit.walletProvider.getAddress()
          const agentSigner = this.agentKit.walletProvider.getSigner()

          const call = this.plugin!.cancel({
            sender: agentAddress,
            signer: agentSigner,
            id,
            proof: proof.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
          })

          const result = await this.agentKit.wallet.usePlugin({
            sender: agentAddress,
            signer: agentSigner,
            escrow: this.agentKit.escrowName,
            calls: [call],
          })

          return JSON.stringify({
            summary: `Cancelled swap ${id}`,
            txIds: result.txIds,
          })
        },
      },
    ]
  }
}
