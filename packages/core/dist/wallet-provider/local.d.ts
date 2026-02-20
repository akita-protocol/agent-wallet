import { type Account, type TransactionSigner } from 'algosdk';
import type { WalletProvider } from './types.js';
export declare class LocalWalletProvider implements WalletProvider {
    readonly name = "local";
    private account;
    private signer;
    constructor(account: Account);
    getAddress(): Promise<string>;
    getSigner(): TransactionSigner;
}
//# sourceMappingURL=local.d.ts.map