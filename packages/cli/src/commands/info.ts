import { bootstrapAgentKit } from '../bootstrap.js'

export async function runInfo(envFileFlag?: string): Promise<void> {
  const agentKit = await bootstrapAgentKit(envFileFlag)

  const [escrowInfo, balanceInfo, allowanceInfo, escrowsList] = await Promise.all([
    agentKit.executeAction('get_escrow_info', {}),
    agentKit.executeAction('get_wallet_balance', { assetIds: ['0'] }),
    agentKit.executeAction('get_allowance_status', { assetId: '0' }),
    agentKit.executeAction('list_escrows', {}),
  ])

  const merged = {
    ...JSON.parse(escrowInfo) as Record<string, unknown>,
    ...JSON.parse(balanceInfo) as Record<string, unknown>,
    allowance: JSON.parse(allowanceInfo) as Record<string, unknown>,
    ...JSON.parse(escrowsList) as Record<string, unknown>,
  }

  console.log(JSON.stringify(merged, null, 2))
}
