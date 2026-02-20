import { z } from 'zod';
export function registerPrompts(server, agentKit) {
    server.prompt('wallet-overview', 'System prompt explaining the agent wallet capabilities and available actions', async () => {
        const actions = agentKit.getActions();
        const agentAddress = await agentKit.walletProvider.getAddress();
        const actionList = actions
            .map((a) => `- **${a.name}**: ${a.description}`)
            .join('\n');
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `You are an AI agent with access to an Algorand blockchain wallet via the ARC58 smart contract standard.`,
                            ``,
                            `**Wallet Configuration:**`,
                            `- Wallet App ID: ${agentKit.walletAppId}`,
                            `- Escrow Name: ${agentKit.escrowName}`,
                            `- Agent Address: ${agentAddress}`,
                            ``,
                            `**Security Model:**`,
                            `Your wallet is an escrow on the user's ARC58 wallet. The user retains full control:`,
                            `- The user can lock the escrow at any time to disable all agent actions`,
                            `- Spending allowances limit how much you can spend per asset`,
                            `- Plugin restrictions limit what methods you can call`,
                            `- Your signing keys are managed by Intermezzo (HashiCorp Vault) - you never see private keys`,
                            ``,
                            `**Available Actions:**`,
                            actionList,
                            ``,
                            `Always check balances and allowances before attempting transactions.`,
                            `If an action fails due to insufficient allowance or a locked escrow, inform the user.`,
                        ].join('\n'),
                    },
                },
            ],
        };
    });
    server.prompt('send-payment', {
        receiver: z.string().optional().describe('Algorand address of the recipient'),
        amount: z.string().optional().describe('Amount to send in base units'),
        asset: z.string().optional().describe('Asset ID (0 for ALGO)'),
    }, async (args) => {
        return {
            messages: [
                {
                    role: 'user',
                    content: {
                        type: 'text',
                        text: [
                            `Please send a payment with the following details:`,
                            `- Receiver: ${args.receiver || '[please specify]'}`,
                            `- Amount: ${args.amount || '[please specify]'} (in base units)`,
                            `- Asset ID: ${args.asset || '0'} (0 = ALGO)`,
                            ``,
                            `Before sending, please:`,
                            `1. Check the escrow balance for this asset`,
                            `2. Check the spending allowance`,
                            `3. Confirm the details with me before executing`,
                        ].join('\n'),
                    },
                },
            ],
        };
    });
}
//# sourceMappingURL=prompts.js.map