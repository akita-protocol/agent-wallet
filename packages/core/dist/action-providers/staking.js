import { z } from 'zod';
import { StakingPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class StakingActionProvider extends ActionProvider {
    name = 'staking';
    plugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.plugin = new StakingPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.stakingPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'stake_tokens',
                description: 'Stake tokens in a staking pool. Requires specifying the asset, lock period type, amount, and expiration.',
                inputSchema: z.object({
                    assetId: z.coerce.bigint().describe('Asset ID to stake'),
                    type: z.coerce.bigint().describe('Lock period type (uint8)'),
                    amount: z.coerce.bigint().describe('Amount of tokens to stake in base units'),
                    expiration: z.coerce.bigint().describe('Stake expiration timestamp'),
                    isUpdate: z.boolean().default(false).describe('Whether this is updating an existing stake'),
                }),
                execute: async (args) => {
                    const { assetId, type, amount, expiration, isUpdate } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.stake({
                        sender: agentAddress,
                        signer: agentSigner,
                        assetId,
                        type,
                        amount,
                        expiration,
                        isUpdate,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Staked ${amount} of asset ${assetId}`,
                        txIds: result.txIds,
                    });
                },
            },
            {
                name: 'withdraw_stake',
                description: 'Withdraw staked tokens from a staking pool.',
                inputSchema: z.object({
                    asset: z.coerce.bigint().describe('Asset ID to withdraw'),
                    type: z.coerce.bigint().describe('Lock period type (uint8)'),
                }),
                execute: async (args) => {
                    const { asset, type } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const call = this.plugin.withdraw({
                        sender: agentAddress,
                        signer: agentSigner,
                        asset,
                        type,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [call],
                    });
                    return JSON.stringify({
                        summary: `Withdrew stake for asset ${asset}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=staking.js.map