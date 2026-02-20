import { ActionProvider, type Action } from './types.js';
export declare class OptInActionProvider extends ActionProvider {
    readonly name = "optin";
    private optInPlugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=optin.d.ts.map