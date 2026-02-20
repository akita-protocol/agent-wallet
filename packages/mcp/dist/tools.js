import { zodToJsonSchema } from './util.js';
export function registerTools(server, agentKit) {
    const actions = agentKit.getActions();
    for (const action of actions) {
        const jsonSchema = zodToJsonSchema(action.inputSchema);
        server.tool(action.name, action.description, jsonSchema, async (args) => {
            try {
                const result = await action.execute(args);
                return { content: [{ type: 'text', text: result }] };
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                return {
                    content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
                    isError: true,
                };
            }
        });
    }
}
//# sourceMappingURL=tools.js.map