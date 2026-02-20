import { makeBasicAccountTransactionSigner } from 'algosdk';
export class LocalWalletProvider {
    name = 'local';
    account;
    signer;
    constructor(account) {
        this.account = account;
        this.signer = makeBasicAccountTransactionSigner(account);
    }
    async getAddress() {
        return this.account.addr.toString();
    }
    getSigner() {
        return this.signer;
    }
}
//# sourceMappingURL=local.js.map