import { bootstrapAgentKit } from './bootstrap.js';
import { Address } from 'algosdk';
async function main() {
    const kit = await bootstrapAgentKit('/Users/kylebreeding/akita/agent-wallet/.env');
    const addr = await kit.walletProvider.getAddress();
    console.log('Agent address (string):', addr);
    console.log('typeof:', typeof addr);
    // Check if Address.fromString works
    const addrObj = Address.fromString(addr);
    console.log('Address object:', addrObj.toString());
    console.log('instanceof Address:', addrObj instanceof Address);
    // Try a read-only operation first (getEscrows uses box reads, not txns)
    const escrows = await kit.wallet.getEscrows();
    console.log('Escrows:', Array.from(escrows.keys()));
    // Now try the operation that fails - balance check
    try {
        const balance = await kit.wallet.balance([0n]);
        console.log('Balance:', balance);
    }
    catch (e) {
        console.error('Balance error:', e.message);
        console.error('Stack:', e.stack?.split('\n').slice(0, 10).join('\n'));
    }
}
main().catch(e => console.error('Fatal:', e));
//# sourceMappingURL=_debug-address.js.map