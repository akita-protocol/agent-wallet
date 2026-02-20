import { ActionProvider, type Action } from './types.js';
export declare class MintActionProvider extends ActionProvider {
    readonly name = "mint";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=mint.d.ts.map