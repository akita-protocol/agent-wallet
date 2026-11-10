import type { AlgorandClient } from '@algorandfoundation/algokit-utils/types/algorand-client';
import type { NetworkAppIds } from '@akita-protocol/sdk';
import { WalletSDK } from '@akita-protocol/sdk/wallet';
import type { AgentKitConfig } from './types.js';
import type { WalletProvider } from './wallet-provider/types.js';
import type { Action } from './action-providers/types.js';
export declare class AgentKit {
    readonly walletAppId: bigint;
    readonly escrowName: string;
    readonly walletProvider: WalletProvider;
    readonly algorand: AlgorandClient;
    readonly wallet: WalletSDK;
    readonly networkAppIds?: NetworkAppIds;
    private actionProviders;
    private actionsCache;
    private constructor();
    /** Async factory that validates the escrow and initializes all providers */
    static from(config: AgentKitConfig): Promise<AgentKit>;
    /** Get all actions from all registered providers */
    getActions(): Action[];
    /** Find an action by name */
    getAction(name: string): Action | undefined;
    /** Validate inputs and execute an action by name */
    executeAction(name: string, args: Record<string, unknown>): Promise<string>;
}
//# sourceMappingURL=agent-kit.d.ts.map