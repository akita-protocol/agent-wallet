import algosdk from 'algosdk';
/** Generate a fresh Algorand account for the agent. */
export function generateAgentKey() {
    const account = algosdk.generateAccount();
    const mnemonic = algosdk.secretKeyToMnemonic(account.sk);
    return {
        address: account.addr.toString(),
        mnemonic,
    };
}
//# sourceMappingURL=key.js.map