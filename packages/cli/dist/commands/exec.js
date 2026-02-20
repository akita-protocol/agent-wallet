import { bootstrapAgentKit } from '../bootstrap.js';
export async function runExec(actionName, jsonArgs, envFileFlag) {
    const agentKit = await bootstrapAgentKit(envFileFlag);
    let args;
    try {
        args = JSON.parse(jsonArgs);
    }
    catch {
        throw new Error(`Invalid JSON arguments: ${jsonArgs}`);
    }
    const result = await agentKit.executeAction(actionName, args);
    console.log(result);
}
//# sourceMappingURL=exec.js.map