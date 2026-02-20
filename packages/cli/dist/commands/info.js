import { bootstrapAgentKit } from '../bootstrap.js';
export async function runInfo(envFileFlag) {
    const agentKit = await bootstrapAgentKit(envFileFlag);
    const [escrowInfo, balanceInfo, allowanceInfo, escrowsList] = await Promise.all([
        agentKit.executeAction('get_escrow_info', {}),
        agentKit.executeAction('get_wallet_balance', { assetIds: ['0'] }),
        agentKit.executeAction('get_allowance_status', { assetId: '0' }),
        agentKit.executeAction('list_escrows', {}),
    ]);
    const merged = {
        ...JSON.parse(escrowInfo),
        ...JSON.parse(balanceInfo),
        allowance: JSON.parse(allowanceInfo),
        ...JSON.parse(escrowsList),
    };
    console.log(JSON.stringify(merged, null, 2));
}
//# sourceMappingURL=info.js.map