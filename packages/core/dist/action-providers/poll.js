import { z } from 'zod';
import { PollPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class PollActionProvider extends ActionProvider {
    name = 'poll';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new PollPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.pollPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'vote_poll',
                description: 'Vote on an active poll. Select one or more options.',
                inputSchema: z.object({
                    pollAppId: z.coerce.bigint().describe('The poll app ID to vote on'),
                    votes: z
                        .array(z.coerce.bigint())
                        .min(1)
                        .describe('Array of vote values for each option'),
                    args: z.array(z.string()).default([]).describe('Gate proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { pollAppId, votes, args: proofs } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.vote({
                        sender: agentAddress,
                        signer: agentSigner,
                        pollAppId,
                        votes,
                        args: proofs.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Voted on poll ${pollAppId}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=poll.js.map