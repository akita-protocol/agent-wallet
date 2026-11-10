import { WalletSDK } from '@akita-protocol/sdk/wallet';
export class AgentKit {
    walletAppId;
    escrowName;
    walletProvider;
    algorand;
    wallet;
    networkAppIds;
    actionProviders;
    actionsCache = null;
    constructor(config, wallet, actionProviders) {
        this.walletAppId = config.walletAppId;
        this.escrowName = config.escrowName;
        this.walletProvider = config.walletProvider;
        this.algorand = config.algorand;
        this.wallet = wallet;
        this.networkAppIds = config.networkAppIds;
        this.actionProviders = actionProviders;
    }
    /** Async factory that validates the escrow and initializes all providers */
    static async from(config) {
        const { walletAppId, walletProvider, algorand, actionProviders = [] } = config;
        // Get agent address and signer from the wallet provider
        const agentAddress = await walletProvider.getAddress();
        const agentSigner = walletProvider.getSigner();
        // Instantiate WalletSDK with the agent's signer as default
        const wallet = new WalletSDK({
            factoryParams: {
                appId: walletAppId,
                defaultSender: agentAddress,
                defaultSigner: agentSigner,
            },
            algorand,
        });
        // Validate the escrow exists on the wallet (box read — no funded sender needed)
        const escrows = await wallet.getEscrows();
        if (!escrows.has(config.escrowName)) {
            throw new Error(`Escrow "${config.escrowName}" not found on wallet ${walletAppId}. ` +
                `The wallet admin must create this escrow before the agent can use it.`);
        }
        const kit = new AgentKit(config, wallet, actionProviders);
        // Initialize action providers — skip any that fail (e.g. missing plugin app IDs on localnet)
        const initialized = [];
        for (const provider of actionProviders) {
            try {
                await provider.initialize(kit);
                initialized.push(provider);
            }
            catch {
                // Provider unavailable (e.g. plugin not deployed) — skip it
            }
        }
        kit.actionProviders = initialized;
        return kit;
    }
    /** Get all actions from all registered providers */
    getActions() {
        if (this.actionsCache)
            return this.actionsCache;
        this.actionsCache = this.actionProviders.flatMap((provider) => provider.getActions());
        return this.actionsCache;
    }
    /** Find an action by name */
    getAction(name) {
        return this.getActions().find((action) => action.name === name);
    }
    /** Validate inputs and execute an action by name */
    async executeAction(name, args) {
        const action = this.getAction(name);
        if (!action) {
            throw new Error(`Action "${name}" not found. Available actions: ${this.getActions().map((a) => a.name).join(', ')}`);
        }
        // Validate inputs against the Zod schema
        const parsed = action.inputSchema.safeParse(args);
        if (!parsed.success) {
            throw new Error(`Invalid args for action "${name}": ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
        }
        return action.execute(parsed.data);
    }
}
//# sourceMappingURL=agent-kit.js.map