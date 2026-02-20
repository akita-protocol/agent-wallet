import type { z } from 'zod';
import type { AgentKit } from '../agent-kit.js';
export interface Action {
    /** Unique action name, e.g. "send_payment" */
    name: string;
    /** LLM-readable description of what this action does */
    description: string;
    /** Zod schema for input validation */
    inputSchema: z.ZodTypeAny;
    /** Execute the action with validated args, returns a human-readable result string */
    execute(args: Record<string, unknown>): Promise<string>;
}
export declare abstract class ActionProvider {
    abstract readonly name: string;
    protected agentKit: AgentKit;
    /** Called by AgentKit during initialization to inject context */
    initialize(agentKit: AgentKit): Promise<void>;
    /** Return all actions this provider supports */
    abstract getActions(): Action[];
}
//# sourceMappingURL=types.d.ts.map