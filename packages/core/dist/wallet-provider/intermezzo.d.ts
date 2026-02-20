import { type TransactionSigner } from 'algosdk';
import type { IntermezzoConfig } from '../types.js';
import type { WalletProvider } from './types.js';
export declare class IntermezzoWalletProvider implements WalletProvider {
    readonly name = "intermezzo";
    private config;
    private auth;
    private cachedAddress;
    constructor(config: IntermezzoConfig);
    /**
     * Two-step authentication:
     * 1. POST {vaultUrl}/v1/auth/approle/login → vault_token
     * 2. POST {apiUrl}/v1/auth/sign-in with { vault_token } → access_token (JWT)
     */
    private authenticate;
    getAddress(): Promise<string>;
    getSigner(): TransactionSigner;
}
//# sourceMappingURL=intermezzo.d.ts.map