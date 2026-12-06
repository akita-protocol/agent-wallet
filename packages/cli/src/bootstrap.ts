import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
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

/**
 * Resolve the .env file path with priority:
 * 1. Explicit --env-file flag value
 * 2. ENV_FILE environment variable
 * 3. .env in the current working directory
 */
export function resolveEnvFile(envFileFlag?: string): string {
  if (envFileFlag) return resolve(envFileFlag)
  if (process.env.ENV_FILE) return resolve(process.env.ENV_FILE)
  return resolve(process.cwd(), '.env')
}

/**
 * Load environment variables from a .env file.
 * Simple key=value parser — does not override existing env vars.
 */
function loadEnvFile(envFilePath: string): void {
  try {
    const content = readFileSync(envFilePath, 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const key = trimmed.slice(0, eqIdx).trim()
      let value = trimmed.slice(eqIdx + 1).trim()
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) {
        process.env[key] = value
      }
    }
  } catch {
    throw new Error(`Could not read env file at ${envFilePath}`)
  }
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

/**
 * Load env from the resolved file path, create AlgorandClient + WalletProvider,
 * instantiate all action providers, and return a ready-to-use AgentKit.
 */
export async function bootstrapAgentKit(envFileFlag?: string): Promise<AgentKit> {
  const envFilePath = resolveEnvFile(envFileFlag)
  loadEnvFile(envFilePath)

  const walletAppId = BigInt(requireEnv('WALLET_APP_ID'))
  const escrowName = requireEnv('ESCROW_NAME')

  const algodUrl = process.env.ALGOD_SERVER || 'https://mainnet-api.algonode.cloud'
  const algodToken = process.env.ALGOD_TOKEN || ''
  const algodPort = process.env.ALGOD_PORT ? parseInt(process.env.ALGOD_PORT) : undefined

  const algorand = AlgorandClient.fromConfig({
    algodConfig: {
      server: algodUrl,
      token: algodToken,
      ...(algodPort !== undefined ? { port: algodPort } : {}),
    },
  })

  const walletProvider = createWalletProvider()

  const network = (process.env.ALGORAND_NETWORK || 'mainnet') as AkitaNetwork
  if (!['localnet', 'testnet', 'mainnet'].includes(network)) {
    throw new Error(`ALGORAND_NETWORK must be localnet, testnet or mainnet, got "${network}"`)
  }
  setCurrentNetwork(network)
  const networkAppIds = getNetworkAppIds(network)

  return AgentKit.from({
    walletAppId,
    escrowName,
    walletProvider,
    algorand,
    networkAppIds,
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
}
