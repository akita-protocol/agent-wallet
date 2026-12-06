import { createRequire } from 'node:module'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { AgentKit } from '@akta/agent-wallet'
import { registerTools } from './tools.js'
import { registerResources } from './resources.js'
import { registerPrompts } from './prompts.js'

// dist/server.js -> the package's own package.json, which every install includes
const { version } = createRequire(import.meta.url)('../package.json') as { version: string }

export function createServer(agentKit: AgentKit): McpServer {
  const server = new McpServer({
    name: 'akita-agent-wallet',
    version,
  })

  registerTools(server, agentKit)
  registerResources(server, agentKit)
  registerPrompts(server, agentKit)

  return server
}
