import { ActionProvider, type Action } from './types.js';
export declare class AuctionActionProvider extends ActionProvider {
    readonly name = "auction";
    private plugin;
    initialize(agentKit: import('../agent-kit.js').AgentKit): Promise<void>;
    getActions(): Action[];
}
//# sourceMappingURL=auction.d.ts.map