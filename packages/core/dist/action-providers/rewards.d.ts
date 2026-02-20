import { ActionProvider, type Action } from './types.js';
export declare class RewardsActionProvider extends ActionProvider {
    readonly name = "rewards";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=rewards.d.ts.map