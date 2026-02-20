import { ActionProvider, type Action } from './types.js';
export declare class PollActionProvider extends ActionProvider {
    readonly name = "poll";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=poll.d.ts.map