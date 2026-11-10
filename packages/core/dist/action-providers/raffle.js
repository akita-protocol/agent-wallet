import { z } from 'zod';
import { RafflePluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class RaffleActionProvider extends ActionProvider {
    name = 'raffle';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new RafflePluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.rafflePlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'enter_raffle',
                description: 'Enter a raffle by purchasing tickets.',
                inputSchema: z.object({
                    appId: z.coerce.bigint().describe('The raffle app ID to enter'),
                    amount: z.coerce.bigint().describe('Entry amount in base units'),
                    marketplace: z.string().default('').describe('Marketplace address'),
                    args: z.array(z.string()).default([]).describe('Gate proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { appId, amount, marketplace, args: proofs } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.enter({
                        sender: agentAddress,
                        signer: agentSigner,
                        appId,
                        amount,
                        marketplace: marketplace || agentAddress,
                        args: proofs.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Entered raffle ${appId} with amount ${amount}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=raffle.js.map