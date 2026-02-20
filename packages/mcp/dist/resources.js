export function registerResources(server, agentKit) {
    // Static resource: wallet configuration
    server.resource('wallet-config', 'wallet://config', { description: 'Current wallet configuration including wallet ID, escrow name, and network' }, async () => {
        const agentAddress = await agentKit.walletProvider.getAddress();
        return {
            contents: [
                {
                    uri: 'wallet://config',
                    mimeType: 'application/json',
                    text: JSON.stringify({
                        walletAppId: agentKit.walletAppId.toString(),
                        escrowName: agentKit.escrowName,
                        agentAddress,
                        providerName: agentKit.walletProvider.name,
                    }, null, 2),
                },
            ],
        };
    });
    // Dynamic resource template: asset balances
    server.resource('wallet-balance', 'wallet://balance/{assetId}', { description: 'Get the balance of a specific asset in the escrow (use 0 for ALGO)' }, async (uri) => {
        const assetIdStr = uri.pathname.split('/').pop() || '0';
        const assetId = BigInt(assetIdStr);
        const balances = await agentKit.wallet.balance([assetId]);
        return {
            contents: [
                {
                    uri: uri.href,
                    mimeType: 'application/json',
                    text: JSON.stringify({
                        assetId: assetId.toString(),
                        balance: balances[0].toString(),
                    }, null, 2),
                },
            ],
        };
    });
    // Dynamic resource template: allowance status
    server.resource('wallet-allowance', 'wallet://allowance/{assetId}', { description: 'Get the spending allowance status for a specific asset' }, async (uri) => {
        const assetIdStr = uri.pathname.split('/').pop() || '0';
        const assetId = BigInt(assetIdStr);
        try {
            const allowance = await agentKit.wallet.getAllowance({
                asset: assetId,
                escrow: agentKit.escrowName,
            });
            return {
                contents: [
                    {
                        uri: uri.href,
                        mimeType: 'application/json',
                        text: JSON.stringify({
                            assetId: assetId.toString(),
                            type: allowance.type,
                            useRounds: allowance.useRounds,
                        }, null, 2),
                    },
                ],
            };
        }
        catch {
            return {
                contents: [
                    {
                        uri: uri.href,
                        mimeType: 'application/json',
                        text: JSON.stringify({
                            assetId: assetId.toString(),
                            error: 'No allowance configured for this asset',
                        }),
                    },
                ],
            };
        }
    });
}
//# sourceMappingURL=resources.js.map