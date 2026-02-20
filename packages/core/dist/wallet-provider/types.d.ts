import type { TransactionSigner } from 'algosdk';
export interface WalletProvider {
    /** Provider name for identification */
    readonly name: string;
    /** Get the agent's address (the Vault-managed or local key address) */
    getAddress(): Promise<string>;
    /** Get a TransactionSigner that signs via this provider */
    getSigner(): TransactionSigner;
}
//# sourceMappingURL=types.d.ts.map