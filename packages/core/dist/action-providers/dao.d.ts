import { ActionProvider, type Action } from './types.js';
export declare class DaoActionProvider extends ActionProvider {
    readonly name = "dao";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=dao.d.ts.map