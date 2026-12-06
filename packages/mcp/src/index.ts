#!/usr/bin/env node
// stdout carries the MCP protocol, so anything a dependency logs must go to stderr instead.
console.log = console.error
console.info = console.error
console.debug = console.error

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  AgentKit,
  IntermezzoWalletProvider,
  WalletInfoActionProvider,
  PayActionProvider,
  OptInActionProvider,
  StakingActionProvider,
  DaoActionProvider,
  MarketplaceActionProvider,
  SwapActionProvider,
  SocialActionProvider,
  SubscriptionsActionProvider,
  MintActionProvider,
  AuctionActionProvider,
  RaffleActionProvider,
  PollActionProvider,
  RewardsActionProvider,
  X402ActionProvider,
} from '@akta/agent-wallet'
import { getNetworkAppIds, setCurrentNetwork, type AkitaNetwork } from '@akita-protocol/sdk'
import { AlgorandClient } from '@algorandfoundation/algokit-utils'
import { createServer } from './server.js'

/**
 * Load environment variables from a .env file if ENV_FILE is set.
 * Simple key=value parser — no dependency needed.
 */
function loadEnvFile(): void {
  const envFile = process.env.ENV_FILE
  if (!envFile) return

  try {
    const content = readFileSync(resolve(envFile), 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const key = trimmed.slice(0, eqIdx).trim()
      let value = trimmed.slice(eqIdx + 1).trim()
      // Strip surrounding quotes
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) {
        process.env[key] = value
      }
    }
  } catch {
    console.error(`Warning: Could not read ENV_FILE at ${envFile}`)
  }
}

const NETWORKS: readonly AkitaNetwork[] = ['localnet', 'testnet', 'mainnet']

function readNetwork(): AkitaNetwork {
  const network = (process.env.ALGORAND_NETWORK || 'mainnet') as AkitaNetwork
  if (!NETWORKS.includes(network)) {
    throw new Error(`ALGORAND_NETWORK must be one of ${NETWORKS.join(', ')}, got "${network}"`)
  }
  return network
}

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function createWalletProvider(): IntermezzoWalletProvider {
  return new IntermezzoWalletProvider({
    apiUrl: requireEnv('INTERMEZZO_API_URL'),
    vaultUrl: process.env.INTERMEZZO_VAULT_URL || 'http://localhost:8200',
    roleId: requireEnv('INTERMEZZO_ROLE_ID'),
    secretId: requireEnv('INTERMEZZO_SECRET_ID'),
    keyName: requireEnv('INTERMEZZO_KEY_NAME'),
  })
}

async function main() {
  // Load .env file if specified
  loadEnvFile()

  // Read configuration from environment variables
  const walletAppId = BigInt(requireEnv('WALLET_APP_ID'))
  const escrowName = requireEnv('ESCROW_NAME')

  // Optional: Algorand network config
  const network = readNetwork()
  setCurrentNetwork(network)
  const algodUrl = process.env.ALGOD_SERVER || 'https://mainnet-api.algonode.cloud'
  const algodToken = process.env.ALGOD_TOKEN || ''
  const algodPort = process.env.ALGOD_PORT ? parseInt(process.env.ALGOD_PORT) : undefined

  // Create AlgorandClient
  const algorand = AlgorandClient.fromConfig({
    algodConfig: {
      server: algodUrl,
      token: algodToken,
      ...(algodPort !== undefined ? { port: algodPort } : {}),
    },
  })

  // Create wallet provider (Intermezzo/Vault)
  const walletProvider = createWalletProvider()

  // Create AgentKit with all action providers
  const agentKit = await AgentKit.from({
    walletAppId,
    escrowName,
    walletProvider,
    algorand,
    networkAppIds: getNetworkAppIds(network),
    actionProviders: [
      new WalletInfoActionProvider(),
      new PayActionProvider(),
      new OptInActionProvider(),
      new StakingActionProvider(),
      new DaoActionProvider(),
      new MarketplaceActionProvider(),
      new SwapActionProvider(),
      new SocialActionProvider(),
      new SubscriptionsActionProvider(),
      new MintActionProvider(),
      new AuctionActionProvider(),
      new RaffleActionProvider(),
      new PollActionProvider(),
      new RewardsActionProvider(),
      new X402ActionProvider(),
    ],
  })

  // Create and start MCP server
  const server = createServer(agentKit)
  const transport = new StdioServerTransport()
  await server.connect(transport)

  console.error('Akita Agent Wallet MCP server running on stdio')
}

main().catch((error) => {
  console.error('Fatal error:', error)
  process.exit(1)
})
