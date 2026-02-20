import { bootstrapAgentKit } from '../bootstrap.js'

export async function runExec(
  actionName: string,
  jsonArgs: string,
  envFileFlag?: string,
): Promise<void> {
  const agentKit = await bootstrapAgentKit(envFileFlag)

  let args: Record<string, unknown>
  try {
    args = JSON.parse(jsonArgs) as Record<string, unknown>
  } catch {
    throw new Error(`Invalid JSON arguments: ${jsonArgs}`)
  }

  const result = await agentKit.executeAction(actionName, args)
  console.log(result)
}
