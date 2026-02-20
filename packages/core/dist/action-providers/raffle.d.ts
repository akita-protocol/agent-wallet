import { ActionProvider, type Action } from './types.js';
export declare class RaffleActionProvider extends ActionProvider {
    readonly name = "raffle";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=raffle.d.ts.map