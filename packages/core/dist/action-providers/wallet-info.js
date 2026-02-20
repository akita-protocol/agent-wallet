import { z } from 'zod';
import { getApplicationAddress } from 'algosdk';
import { ActionProvider } from './types.js';
export class WalletInfoActionProvider extends ActionProvider {
    name = 'wallet-info';
    getActions() {
        return [
            {
                name: 'get_wallet_balance',
                description: 'Get the total balance of the wallet contract for one or more assets. ' +
                    'This is the shared balance across ALL escrows, not a specific escrow\'s spending limit. ' +
                    'Use get_allowance_status to check what this escrow can actually spend. Use asset ID 0 for ALGO.',
                inputSchema: z.object({
                    assetIds: z
                        .array(z.coerce.bigint())
                        .min(1)
                        .describe('Array of asset IDs to query. Use 0 for ALGO.'),
                }),
                execute: async (args) => {
                    const { assetIds } = args;
                    const balances = await this.agentKit.wallet.balance(assetIds);
                    const result = assetIds.map((id, i) => ({
                        assetId: id.toString(),
                        balance: balances[i].toString(),
                    }));
                    return JSON.stringify({ balances: result });
                },
            },
            {
                name: 'get_escrow_info',
                description: 'Get information about the agent escrow including its app ID and locked status.',
                inputSchema: z.object({}),
                execute: async () => {
                    const info = await this.agentKit.wallet.getEscrow(this.agentKit.escrowName);
                    return JSON.stringify({
                        escrowName: this.agentKit.escrowName,
                        walletAppId: this.agentKit.walletAppId.toString(),
                        escrowId: info.id.toString(),
                        locked: info.locked,
                    });
                },
            },
            {
                name: 'get_allowance_status',
                description: 'Get the remaining spending allowance for an asset on this escrow.',
                inputSchema: z.object({
                    assetId: z.coerce
                        .bigint()
                        .describe('The asset ID to check allowance for. Use 0 for ALGO.'),
                }),
                execute: async (args) => {
                    const { assetId } = args;
                    try {
                        const allowance = await this.agentKit.wallet.getAllowance({
                            asset: assetId,
                            escrow: this.agentKit.escrowName,
                        });
                        const base = {
                            assetId: assetId.toString(),
                            type: allowance.type,
                            useRounds: allowance.useRounds,
                            last: allowance.last.toString(),
                            start: allowance.start.toString(),
                        };
                        if (allowance.type === 'flat') {
                            return JSON.stringify({
                                ...base,
                                spent: allowance.spent.toString(),
                                amount: allowance.amount.toString(),
                            });
                        }
                        else if (allowance.type === 'window') {
                            return JSON.stringify({
                                ...base,
                                spent: allowance.spent.toString(),
                                amount: allowance.amount.toString(),
                                interval: allowance.interval.toString(),
                            });
                        }
                        else {
                            return JSON.stringify({
                                ...base,
                                max: allowance.max.toString(),
                                lastLeftover: allowance.lastLeftover.toString(),
                                rate: allowance.rate.toString(),
                                interval: allowance.interval.toString(),
                            });
                        }
                    }
                    catch {
                        return JSON.stringify({
                            assetId: assetId.toString(),
                            error: 'No allowance found for this asset on the escrow',
                        });
                    }
                },
            },
            {
                name: 'get_installed_plugins',
                description: 'List the plugins installed on this agent escrow.',
                inputSchema: z.object({}),
                execute: async () => {
                    const plugins = await this.agentKit.wallet.getPlugins();
                    const escrowName = this.agentKit.escrowName;
                    // ValueMap keys are `${pluginAppId}${callerAddress}${escrowName}`
                    // Filter to only plugins bound to this agent's escrow
                    const entries = Array.from(plugins.entries())
                        .filter(([key]) => key.endsWith(escrowName))
                        .map(([key, info]) => ({
                        key,
                        escrowId: info.escrow.toString(),
                        admin: info.admin,
                        useRounds: info.useRounds,
                        cooldown: info.cooldown.toString(),
                        methodCount: info.methods.length,
                    }));
                    return JSON.stringify({ plugins: entries });
                },
            },
            {
                name: 'list_escrows',
                description: 'List all escrows on this wallet with their names, app IDs, addresses, and lock status. ' +
                    'Use this to look up the address of another escrow by name (e.g. "savings").',
                inputSchema: z.object({}),
                execute: async () => {
                    const escrows = await this.agentKit.wallet.getEscrows();
                    const entries = Array.from(escrows.entries()).map(([name, info]) => ({
                        name,
                        escrowId: info.id.toString(),
                        address: getApplicationAddress(info.id).toString(),
                        locked: info.locked,
                    }));
                    return JSON.stringify({ escrows: entries });
                },
            },
        ];
    }
}
//# sourceMappingURL=wallet-info.js.map