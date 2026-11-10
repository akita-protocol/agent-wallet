import type { AlgorandClient } from '@algorandfoundation/algokit-utils/types/algorand-client';
import type { NetworkAppIds } from '@akita-protocol/sdk';
import type { WalletProvider } from './wallet-provider/types.js';
import type { ActionProvider } from './action-providers/types.js';
export interface IntermezzoConfig {
    /** Intermezzo Pawn API base URL (e.g. http://localhost:3100) */
    apiUrl: string;
    /** HashiCorp Vault API base URL (e.g. http://localhost:8200) */
    vaultUrl: string;
    /** Vault AppRole role ID */
    roleId: string;
    /** Vault AppRole secret ID */
    secretId: string;
    /** Name of the key in Vault */
    keyName: string;
}
export interface AgentKitConfig {
    /** The app ID of the user's ARC58 wallet */
    walletAppId: bigint;
    /** Name of the escrow on the wallet (agent's escrow) */
    escrowName: string;
    /** Wallet provider for signing transactions */
    walletProvider: WalletProvider;
    /** AlgorandClient instance */
    algorand: AlgorandClient;
    /** Action providers to register */
    actionProviders?: ActionProvider[];
    /** Pre-resolved network app IDs from @akita-protocol/sdk */
    networkAppIds?: NetworkAppIds;
}
export interface ActionResult {
    /** Human-readable summary of what happened */
    summary: string;
    /** Transaction IDs from the action */
    txIds: string[];
    /** Structured data returned by the action */
    data?: Record<string, unknown>;
}
//# sourceMappingURL=types.d.ts.map