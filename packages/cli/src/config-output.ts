import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { ConnectResponse, AgentInstallResponse } from '@akita-protocol/sdk/connect'

// ---------------------------------------------------------------------------
// Network → Algod URL mapping
// ---------------------------------------------------------------------------

const ALGOD_URLS: Record<string, string> = {
  localnet: 'http://localhost:4001',
  testnet: 'https://testnet-api.algonode.cloud',
  mainnet: 'https://mainnet-api.algonode.cloud',
}

// ---------------------------------------------------------------------------
// .env file
// ---------------------------------------------------------------------------

export interface EnvConfig {
  intermezzoApiUrl: string
  intermezzoVaultUrl: string
  intermezzoRoleId: string
  intermezzoSecretId: string
  intermezzoKeyName: string
  walletAppId: string
  escrowName: string
  network: string
}

/** Write a .env file with the agent wallet configuration. */
export function writeEnvFile(config: EnvConfig, dir: string = process.cwd()): string {
  const algodServer = ALGOD_URLS[config.network] || ALGOD_URLS.mainnet

  const lines = [
    '# Akita Agent Wallet Configuration',
    `# Generated on ${new Date().toISOString()}`,
    '',
    '# Intermezzo / Vault signing credentials (keep secret!)',
    `INTERMEZZO_API_URL=${config.intermezzoApiUrl}`,
    `INTERMEZZO_VAULT_URL=${config.intermezzoVaultUrl}`,
    `INTERMEZZO_ROLE_ID=${config.intermezzoRoleId}`,
    `INTERMEZZO_SECRET_ID=${config.intermezzoSecretId}`,
    `INTERMEZZO_KEY_NAME=${config.intermezzoKeyName}`,
    '',
    '# Wallet configuration',
    `WALLET_APP_ID=${config.walletAppId}`,
    `ESCROW_NAME=${config.escrowName}`,
    '',
    '# Network',
    `ALGORAND_NETWORK=${config.network}`,
    `ALGOD_SERVER=${algodServer}`,
    ...(config.network === 'localnet'
      ? [`ALGOD_TOKEN=${'a'.repeat(64)}`]
      : []),
    '',
  ]

  const filePath = resolve(dir, '.env')
  writeFileSync(filePath, lines.join('\n'), 'utf-8')
  return filePath
}

// ---------------------------------------------------------------------------
// MCP config JSON
// ---------------------------------------------------------------------------

/** Generate the MCP server config block for claude_desktop_config.json. */
export function generateMcpConfig(envFilePath: string): string {
  const config = {
    mcpServers: {
      'akita-agent-wallet': {
        command: 'npx',
        args: ['@akita-protocol/agent-wallet-mcp'],
        env: {
          ENV_FILE: envFilePath,
        },
      },
    },
  }

  return JSON.stringify(config, null, 2)
}

/** Print the MCP server config block and instructions. */
export function printMcpConfig(envFilePath: string): void {
  console.log()
  console.log('Add this to your claude_desktop_config.json (or equivalent MCP config):')
  console.log()
  console.log(generateMcpConfig(envFilePath))
  console.log()
}
