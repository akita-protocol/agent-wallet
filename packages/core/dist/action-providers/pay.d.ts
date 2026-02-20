import { ActionProvider, type Action } from './types.js';
export declare class PayActionProvider extends ActionProvider {
    readonly name = "pay";
    private payPlugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=pay.d.ts.map