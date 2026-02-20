import { ActionProvider, type Action } from './types.js';
export declare class SocialActionProvider extends ActionProvider {
    readonly name = "social";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=social.d.ts.map