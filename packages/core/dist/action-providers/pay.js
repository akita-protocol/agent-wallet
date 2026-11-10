import { z } from 'zod';
import { PayPluginSDK } from '@akita-protocol/sdk/wallet';
import { ActionProvider } from './types.js';
export class PayActionProvider extends ActionProvider {
    name = 'pay';
    payPlugin = null;
    async initialize(agentKit) {
        await super.initialize(agentKit);
        this.payPlugin = new PayPluginSDK({
            factoryParams: { appId: agentKit.networkAppIds?.payPlugin },
            algorand: agentKit.algorand,
        });
    }
    getActions() {
        return [
            {
                name: 'send_payment',
                description: 'Send ALGO or an ASA (Algorand Standard Asset) from the agent escrow to one or more recipients. ' +
                    'Amounts are in base units (microALGO for ALGO, smallest unit for ASAs). ' +
                    'Use asset ID 0 for ALGO payments.',
                inputSchema: z.object({
                    payments: z
                        .array(z.object({
                        receiver: z
                            .string()
                            .describe('The Algorand address of the recipient'),
                        amount: z.coerce
                            .bigint()
                            .describe('Amount to send in base units'),
                        asset: z.coerce
                            .bigint()
                            .describe('Asset ID to send. Use 0 for ALGO.'),
                    }))
                        .min(1)
                        .describe('Array of payments to send'),
                    fundsRequest: z
                        .array(z.object({
                        asset: z.coerce.bigint().describe('Asset ID to request'),
                        amount: z.coerce.bigint().describe('Amount to request in base units'),
                    }))
                        .optional()
                        .describe('Request funds from the wallet allowance into the escrow before spending. ' +
                        'Only needed when the escrow balance is insufficient. ' +
                        'Each entry specifies an asset and amount to draw from the allowance.'),
                }),
                execute: async (args) => {
                    const { payments, fundsRequest } = args;
                    const agentAddress = await this.agentKit.walletProvider.getAddress();
                    const agentSigner = this.agentKit.walletProvider.getSigner();
                    const payCall = this.payPlugin.pay({
                        sender: agentAddress,
                        signer: agentSigner,
                        payments,
                    });
                    const result = await this.agentKit.wallet.usePlugin({
                        sender: agentAddress,
                        signer: agentSigner,
                        escrow: this.agentKit.escrowName,
                        calls: [payCall],
                        ...(fundsRequest ? { fundsRequest } : {}),
                    });
                    const summary = payments
                        .map((p) => `${p.amount} of asset ${p.asset} to ${p.receiver}`)
                        .join(', ');
                    return JSON.stringify({
                        summary: `Sent ${summary}`,
                        txIds: result.txIds,
                    });
                },
            },
        ];
    }
}
//# sourceMappingURL=pay.js.map