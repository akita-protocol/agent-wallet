import { ActionProvider, type Action } from './types.js';
export declare class StakingActionProvider extends ActionProvider {
    readonly name = "staking";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=staking.d.ts.map