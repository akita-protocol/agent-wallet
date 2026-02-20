import { ActionProvider, type Action } from './types.js';
export declare class MarketplaceActionProvider extends ActionProvider {
    readonly name = "marketplace";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=marketplace.d.ts.map