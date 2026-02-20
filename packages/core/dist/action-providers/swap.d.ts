import { ActionProvider, type Action } from './types.js';
export declare class SwapActionProvider extends ActionProvider {
    readonly name = "swap";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=swap.d.ts.map