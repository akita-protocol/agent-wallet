import { ActionProvider, type Action } from './types.js';
export declare class SubscriptionsActionProvider extends ActionProvider {
    readonly name = "subscriptions";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=subscriptions.d.ts.map