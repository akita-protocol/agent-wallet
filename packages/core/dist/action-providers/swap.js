import { z } from 'zod';
import { HyperSwapPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class SwapActionProvider extends ActionProvider {
    name = 'swap';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new HyperSwapPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.hyperSwapPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'create_swap',
                description: 'Create a new swap offer specifying asset merkle roots and expiration.',
                inputSchema: z.object({
                    root: z.string().describe('32-byte asset merkle root as hex'),
                    leaves: z.coerce.bigint().describe('Number of leaves in the merkle tree'),
                    participantsRoot: z.string().describe('32-byte participants merkle root as hex'),
                    participantLeaves: z.coerce.bigint().describe('Number of participant leaves'),
                    expiration: z.coerce.bigint().describe('Expiration timestamp or round'),
                }),
                execute: async (args) => {
                    const { root, leaves, participantsRoot, participantLeaves, expiration } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.offer({
                        sender: agentAddress,
                        signer: agentSigner,
                        root: new Uint8Array(Buffer.from(root, 'hex')),
                        leaves,
                        participantsRoot: new Uint8Array(Buffer.from(participantsRoot, 'hex')),
                        participantLeaves,
                        expiration,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Created swap offer`,
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'accept_swap',
                description: 'Accept an existing swap offer.',
                inputSchema: z.object({
                    id: z.coerce.bigint().describe('The swap ID to accept'),
                    proof: z.array(z.string()).default([]).describe('Merkle proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { id, proof } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.accept({
                        sender: agentAddress,
                        signer: agentSigner,
                        id,
                        proof: proof.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Accepted swap ${id}`,
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'cancel_swap',
                description: 'Cancel a swap offer you created.',
                inputSchema: z.object({
                    id: z.coerce.bigint().describe('The swap ID to cancel'),
                    proof: z.array(z.string()).default([]).describe('Merkle proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { id, proof } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.cancel({
                        sender: agentAddress,
                        signer: agentSigner,
                        id,
                        proof: proof.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Cancelled swap ${id}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=swap.js.map