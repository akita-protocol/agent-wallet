import { z } from 'zod';
import { OptInPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class OptInActionProvider extends ActionProvider {
    name = 'optin';
    optInPlugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.optInPlugin = new OptInPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.optinPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'opt_in_asset',
                description: 'Opt the agent escrow into one or more Algorand Standard Assets (ASAs). ' +
                    'The escrow must be opted in to an asset before it can receive it.',
                inputSchema: z.object({
                    assets: z
                        .array(z.coerce.bigint())
                        .min(1)
                        .describe('Array of asset IDs to opt in to'),
                }),
                execute: async (args) => {
                    const { assets } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const optInCall = this.optInPlugin.optIn({
                        sender: agentAddress,
                        signer: agentSigner,
                        assets,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [optInCall],
                    });
                    return JSON.stringify({
                        summary: `Opted in to assets: ${assets.map((a) => a.toString()).join(', ')}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=optin.js.map