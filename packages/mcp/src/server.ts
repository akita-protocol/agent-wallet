import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { AgentKit } from '@akita-protocol/agent-wallet'
import { registerTools } from './tools.js'
import { registerResources } from './resources.js'
import { registerPrompts } from './prompts.js'

export function createServer(agentKit: AgentKit): McpServer {
  const server = new McpServer({
    name: 'akita-agent-wallet',
    version: '0.0.1',
  })

  registerTools(server, agentKit)
  registerResources(server, agentKit)
  registerPrompts(server, agentKit)

  return server
}
