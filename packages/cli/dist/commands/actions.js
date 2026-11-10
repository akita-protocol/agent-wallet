import { zodToJsonSchema } from '@akita-protocol/agent-wallet';
import { bootstrapAgentKit } from '../bootstrap.js';
export async function runActions(envFileFlag) {
    const agentKit = await bootstrapAgentKit(envFileFlag);
    const actions = agentKit.getActions();
    const output = actions.map((action) => ({
        name: action.name,
        description: action.description,
        inputSchema: zodToJsonSchema(action.inputSchema),
    }));
    console.log(JSON.stringify(output, null, 2));
}
//# sourceMappingURL=actions.js.map