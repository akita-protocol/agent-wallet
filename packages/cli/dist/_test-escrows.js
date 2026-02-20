import { bootstrapAgentKit } from './bootstrap.js';
async function main() {
    const kit = await bootstrapAgentKit('/Users/kylebreeding/akita/agent-wallet/.env');
    // Get escrow info (box read, no fee needed)
    const escrowInfo = await kit.executeAction('get_escrow_info', {});
    console.log('Escrow info:', escrowInfo);
    // List escrows to find Savings address
    const escrows = await kit.wallet.getEscrows();
    for (const [name, info] of escrows.entries()) {
        console.log(`Escrow "${name}": id=${info.id}`);
    }
}
main().catch((e) => console.error('Error:', e.message || e));
//# sourceMappingURL=_test-escrows.js.map