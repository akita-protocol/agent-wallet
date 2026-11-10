import { z } from 'zod';
import { AsaMintPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class MintActionProvider extends ActionProvider {
    name = 'mint';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new AsaMintPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.asaMintPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'mint_asset',
                description: 'Mint (create) one or more new Algorand Standard Assets. ' +
                    'Specify the asset parameters for each asset to create.',
                inputSchema: z.object({
                    assets: z
                        .array(z.object({
                        assetName: z.string().describe('Name of the asset'),
                        unitName: z.string().describe('Unit name (ticker symbol)'),
                        total: z.coerce.bigint().describe('Total supply'),
                        decimals: z.coerce.bigint().describe('Number of decimals'),
                        manager: z.string().describe('Manager address'),
                        reserve: z.string().describe('Reserve address'),
                        freeze: z.string().describe('Freeze address'),
                        clawback: z.string().describe('Clawback address'),
                        defaultFrozen: z.boolean().default(false).describe('Whether the asset is frozen by default'),
                        url: z.string().default('').describe('URL associated with the asset'),
                    }))
                        .min(1)
                        .describe('Array of asset definitions to create'),
                }),
                execute: async (args) => {
                    const { assets } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.mint({
                        sender: agentAddress,
                        signer: agentSigner,
                        assets,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Minted ${assets.length} asset(s): ${assets.map((a) => a.assetName).join(', ')}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=mint.js.map