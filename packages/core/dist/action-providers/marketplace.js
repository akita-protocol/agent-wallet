import { z } from 'zod';
import { MarketplacePluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class MarketplaceActionProvider extends ActionProvider {
    name = 'marketplace';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new MarketplacePluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.marketplacePlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'list_nft',
                description: 'List an NFT for sale on the marketplace. Specify the asset, price, and listing details.',
                inputSchema: z.object({
                    asset: z.coerce.bigint().describe('Asset ID of the NFT to list'),
                    assetAmount: z.coerce.bigint().describe('Amount of the asset to list'),
                    price: z.coerce.bigint().describe('Price in base units'),
                    paymentAsset: z.coerce.bigint().describe('Asset ID for payment (0 for ALGO)'),
                    expiration: z.coerce.bigint().default(0n).describe('Listing expiration (0 for no expiry)'),
                    reservedFor: z.string().default('').describe('Address reserved for (empty for open)'),
                    gateId: z.coerce.bigint().default(0n).describe('Gate ID for gated listing (0 for none)'),
                    marketplace: z.string().describe('Marketplace address'),
                    name: z.string().describe('Listing name/description'),
                    proof: z.array(z.string()).default([]).describe('Gate proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { asset, assetAmount, price, paymentAsset, expiration, reservedFor, gateId, marketplace, name, proof, } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.list({
                        sender: agentAddress,
                        signer: agentSigner,
                        asset,
                        assetAmount,
                        price,
                        paymentAsset,
                        expiration,
                        reservedFor,
                        gateId,
                        marketplace,
                        name,
                        proof: proof.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Listed asset ${asset} for ${price} of asset ${paymentAsset}`,
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'purchase_nft',
                description: 'Purchase a listed NFT from the marketplace.',
                inputSchema: z.object({
                    appId: z.coerce.bigint().describe('The listing app ID to purchase'),
                    marketplace: z.string().describe('Marketplace address'),
                    proofs: z.array(z.string()).default([]).describe('Gate proofs as hex strings'),
                }),
                execute: async (args) => {
                    const { appId, marketplace, proofs } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.purchase({
                        sender: agentAddress,
                        signer: agentSigner,
                        appId,
                        marketplace,
                        args: proofs.map((p) => new Uint8Array(Buffer.from(p, 'hex'))),
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Purchased listing ${appId}`,
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'delist_nft',
                description: 'Remove an NFT listing from the marketplace.',
                inputSchema: z.object({
                    appId: z.coerce.bigint().describe('The listing app ID to remove'),
                }),
                execute: async (args) => {
                    const { appId } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.delist({
                        sender: agentAddress,
                        signer: agentSigner,
                        appId,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Delisted listing ${appId}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=marketplace.js.map