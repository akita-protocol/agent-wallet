import { z } from 'zod';
import { DAOPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class DaoActionProvider extends ActionProvider {
    name = 'dao';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new DAOPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.daoPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'create_proposal',
                description: 'Create a new DAO proposal. Requires a content identifier (36-byte CID) and action definitions.',
                inputSchema: z.object({
                    cid: z.string().describe('36-byte content identifier as hex string'),
                    actions: z
                        .array(z.object({
                        type: z.number().int().describe('Action type code'),
                        data: z.string().describe('Action data as hex string'),
                    }))
                        .describe('Array of proposal actions'),
                }),
                execute: async (args) => {
                    const { cid, actions } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.newProposal({
                        sender: agentAddress,
                        signer: agentSigner,
                        cid: new Uint8Array(Buffer.from(cid, 'hex')),
                        actions: actions.map((a) => [
                            a.type,
                            new Uint8Array(Buffer.from(a.data, 'hex')),
                        ]),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: 'Created DAO proposal',
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'vote_proposal',
                description: 'Vote on an existing DAO proposal.',
                inputSchema: z.object({
                    proposalId: z.coerce.bigint().describe('The proposal ID to vote on'),
                    vote: z.number().int().min(0).max(255).describe('Vote value (e.g. 0=against, 1=for)'),
                }),
                execute: async (args) => {
                    const { proposalId, vote } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.voteProposal({
                        sender: agentAddress,
                        signer: agentSigner,
                        proposalId,
                        vote,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Voted ${vote} on proposal ${proposalId}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=dao.js.map