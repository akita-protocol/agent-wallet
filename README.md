# Akita Agent Wallet

Give AI agents a secure, on-chain wallet on Algorand. Akita Agent Wallet lets any LLM-powered agent send payments, stake tokens, trade NFTs, vote in DAOs, and more — all through a sandboxed escrow with spending limits set by the wallet owner.

Built on the [ARC-58](https://github.com/algorandfoundation/ARCs/pull/258) abstracted account standard, with transaction signing powered by [Intermezzo](https://github.com/algorandfoundation/intermezzo) (HashiCorp Vault).

## How It Works

```
┌──────────────┐      ┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│   AI Agent   │─────▶│  Agent Kit   │─────▶│  Intermezzo  │─────▶│  Algorand    │
│ (Claude, etc)│      │  (Actions)   │      │  (Vault)     │      │  (ARC-58)    │
└──────────────┘      └──────────────┘      └──────────────┘      └──────────────┘
```

1. The wallet owner creates an **escrow** on their ARC-58 wallet and assigns the agent's key
2. The owner configures **plugins** (pay, stake, swap, etc.) and **spending allowances**
3. The agent uses the SDK to execute actions — each action goes through the escrow's plugin system
4. Transactions are signed by Intermezzo (Vault) using the agent's key, never exposed to the agent

## Packages

| Package | Name | Description |
|---------|------|-------------|
| [`packages/core`](./packages/core) | `@akta/agent-wallet` | Core SDK — AgentKit, action providers, wallet providers |
| [`packages/mcp`](./packages/mcp) | `@akta/agent-wallet-mcp` | MCP server for Claude Desktop and other MCP clients |
| [`packages/cli`](./packages/cli) | `@akta/agent-wallet-cli` | Interactive setup wizard and CLI tools |

## Quick Start

### Prerequisites

- **Node.js** >= 20
- **pnpm** >= 8
- **Docker** (for Intermezzo / Vault signing services)
- **Akita mobile app** (to approve agent installation)

### 1. Clone and install

```bash
git clone https://github.com/akita-protocol/agent-wallet.git
cd agent-wallet
pnpm install
pnpm build
```

### 2. Run setup

```bash
pnpm setup
```

The setup wizard will:

1. **Start Intermezzo services** — spins up HashiCorp Vault and Pawn in Docker
2. **Prompt for configuration** — agent name, network (mainnet/testnet/localnet), plugins, and spending allowance
3. **Generate an agent key** — creates an ed25519 key in Vault for signing transactions
4. **Display a QR code** — scan with your Akita app to connect. The QR code carries a one-time secret, and every message between the CLI and the app is authenticated with it (connect protocol v3), so the signaling server can't read or forge the install request
5. **Send install request** — the app creates the escrow, installs plugins, and approves the agent
6. **Write config files** — generates `.env`, MCP config, and Claude Code skill file

### 3. Connect to your AI agent

**For Claude Desktop (MCP):**

Add the output MCP config to your `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "akita-agent-wallet": {
      "command": "npx",
      "args": ["-y", "@akta/agent-wallet-mcp"],
      "env": {
        "ENV_FILE": "/absolute/path/to/.env"
      }
    }
  }
}
```

**For Claude Code:**

The setup wizard generates a `SKILL.md` file automatically. Place it in your `.claude/` directory and Claude Code will discover it as a slash command.

**For other agents:**

Use the core SDK directly — see [Programmatic Usage](#programmatic-usage) below.

---

## Available Actions

The agent wallet supports 14 action providers with 25+ individual actions:

### Wallet Management
| Action | Description |
|--------|-------------|
| `get_wallet_balance` | Balances in the wallet's main account (which allowances draw from) and in the agent's escrow |
| `get_escrow_info` | Get escrow app ID, name, and lock status |
| `get_allowance_status` | Check remaining spending allowance for an asset |
| `get_installed_plugins` | List all plugins bound to this escrow |
| `list_escrows` | List all escrows on the wallet |

### Payments & Assets
| Action | Description |
|--------|-------------|
| `send_payment` | Send ALGO or ASA payments from the escrow |
| `opt_in_asset` | Opt the escrow into receiving a new asset |
| `mint_asset` | Create (mint) a new ASA with custom parameters |

### DeFi
| Action | Description |
|--------|-------------|
| `stake_tokens` | Stake tokens to earn rewards |
| `withdraw_stake` | Withdraw staked tokens |
| `create_swap` | Create a HyperSwap offer from the full trade and participant lists |
| `accept_swap` | Accept an offer, given the same lists and expiration the offeror shared |
| `cancel_swap` | Cancel your swap offer |
| `subscribe` | Set up a recurring subscription payment |
| `trigger_payment` | Trigger a subscription payment |

### NFT Marketplace
| Action | Description |
|--------|-------------|
| `list_nft` | List an NFT for sale on the marketplace |
| `purchase_nft` | Purchase a listed NFT, up to a maximum price |
| `delist_nft` | Remove an NFT listing |
| `place_bid` | Place a bid in an auction |
| `enter_raffle` | Enter a raffle |

### Governance & Social
| Action | Description |
|--------|-------------|
| `create_proposal` | Create a DAO proposal |
| `vote_proposal` | Vote on a DAO proposal |
| `vote_poll` | Vote on a community poll |
| `create_post` | Create a post on Akita social |
| `follow_user` | Follow a user on Akita social |

### Rewards
| Action | Description |
|--------|-------------|
| `claim_rewards` | Claim staking and participation rewards |

---

## CLI Reference

```bash
akita-agent-wallet <command> [options]
```

| Command | Description |
|---------|-------------|
| `setup` | Interactive setup wizard (default) |
| `info` | Display wallet status, balances, and escrow info |
| `actions` | List all available actions with their input schemas |
| `exec <action> [json]` | Execute an action with JSON arguments |

All commands accept `--env-file <path>` to specify a custom `.env` file location.

### Examples

```bash
# Check wallet status
akita-agent-wallet info

# List available actions
akita-agent-wallet actions

# Send a payment
akita-agent-wallet exec send_payment '{"receiver":"ADDR...","amount":1000000}'

# Use a custom env file
akita-agent-wallet info --env-file /path/to/.env
```

---

## Programmatic Usage

Use the core SDK (`@akta/agent-wallet`) to integrate agent wallet capabilities into any application. Install it with its peer dependencies:

```bash
npm install @akta/agent-wallet @akita-protocol/sdk algosdk @algorandfoundation/algokit-utils
```

```typescript
import { AlgorandClient } from '@algorandfoundation/algokit-utils'
import { getNetworkAppIds, setCurrentNetwork } from '@akita-protocol/sdk'
import {
  AgentKit,
  IntermezzoWalletProvider,
  PayActionProvider,
  WalletInfoActionProvider,
  OptInActionProvider,
  StakingActionProvider,
} from '@akta/agent-wallet'

// 1. Create a wallet provider
const walletProvider = new IntermezzoWalletProvider({
  apiUrl: 'http://localhost:3100',
  vaultUrl: 'http://localhost:8200',
  roleId: process.env.INTERMEZZO_ROLE_ID!,
  secretId: process.env.INTERMEZZO_SECRET_ID!,
  keyName: process.env.INTERMEZZO_KEY_NAME!,
})

// 2. Initialize AlgorandClient
const algorand = AlgorandClient.testNet() // or .mainNet(), .defaultLocalNet()
setCurrentNetwork('testnet') // tells the SDK which Akita app IDs to use

// 3. Create AgentKit with desired action providers
const agentKit = await AgentKit.from({
  walletAppId: BigInt(process.env.WALLET_APP_ID!),
  escrowName: process.env.ESCROW_NAME!,
  walletProvider,
  algorand,
  networkAppIds: getNetworkAppIds('testnet'),
  actionProviders: [
    new WalletInfoActionProvider(),
    new PayActionProvider(),
    new OptInActionProvider(),
    new StakingActionProvider(),
  ],
})

// 4. List available actions
const actions = agentKit.getActions()
console.log(actions.map(a => `${a.name}: ${a.description}`))

// 5. Execute an action
const result = await agentKit.executeAction('send_payment', {
  receiver: 'RECIPIENT_ADDRESS',
  amount: 1_000_000, // 1 ALGO in microAlgos
})
console.log(result)
```

### Custom Action Providers

Extend the wallet with custom actions by implementing the `ActionProvider` abstract class:

```typescript
import { ActionProvider, type Action } from '@akta/agent-wallet'
import { z } from 'zod'

class MyCustomProvider extends ActionProvider {
  readonly name = 'my-custom-provider'

  getActions(): Action[] {
    return [
      {
        name: 'my_action',
        description: 'Does something custom',
        inputSchema: z.object({
          param: z.string().describe('A required parameter'),
        }),
        execute: async (args) => {
          const { param } = args as { param: string }
          // Use this.agentKit to access wallet, algorand client, etc.
          return JSON.stringify({ summary: `Did something with ${param}`, txIds: [] })
        },
      },
    ]
  }
}
```

---

## Architecture

### Security Model

The agent wallet uses a layered security model:

- **ARC-58 Escrow** — the agent operates within a sandboxed escrow on the owner's wallet. The escrow can be locked or revoked at any time by the wallet owner.
- **Plugin System** — each action (pay, stake, swap) is a plugin that must be explicitly installed on the escrow. The agent can only execute actions for installed plugins.
- **Spending Allowances** — the wallet owner sets daily spending limits (window, flat, or drip) per asset. The agent cannot exceed these limits.
- **Vault Signing** — the agent's private key never leaves HashiCorp Vault. Transactions are signed remotely via the Vault transit engine.
- **Intermezzo Auth** — two-step authentication (Vault AppRole + Pawn JWT) with automatic token caching and renewal.

### Intermezzo Services

The setup wizard runs two Docker containers:

| Service | Port | Description |
|---------|------|-------------|
| **Vault** (HashiCorp) | 8200 | Key storage and transaction signing via transit engine |
| **Pawn** (Intermezzo) | 3100 | REST API layer over Vault, manages ed25519 keys and JWTs |

These services must be running whenever the agent signs transactions. The Docker Compose file is located at `packages/cli/docker/docker-compose.yml`.

### Monorepo Structure

```
agent-wallet/
├── packages/
│   ├── core/                       # @akta/agent-wallet
│   │   └── src/
│   │       ├── agent-kit.ts        # AgentKit class (main entry point)
│   │       ├── types.ts            # Config and result types
│   │       ├── zod-to-json-schema.ts
│   │       ├── wallet-provider/
│   │       │   ├── local.ts        # LocalWalletProvider (dev/testing)
│   │       │   └── intermezzo.ts   # IntermezzoWalletProvider (production)
│   │       └── action-providers/
│   │           ├── wallet-info.ts  # Balance, escrow info, allowances
│   │           ├── pay.ts          # ALGO/ASA payments
│   │           ├── optin.ts        # Asset opt-in
│   │           ├── staking.ts      # Stake/withdraw
│   │           ├── dao.ts          # Proposals and voting
│   │           ├── marketplace.ts  # NFT listings
│   │           ├── swap.ts         # HyperSwap
│   │           ├── social.ts       # Posts and follows
│   │           ├── subscriptions.ts
│   │           ├── mint.ts         # Asset minting
│   │           ├── auction.ts      # Auction bids
│   │           ├── raffle.ts       # Raffle entries
│   │           ├── poll.ts         # Poll voting
│   │           └── rewards.ts      # Reward claims
│   ├── mcp/                        # @akta/agent-wallet-mcp
│   │   └── src/
│   │       ├── index.ts            # Entry point, env loading
│   │       ├── server.ts           # MCP server creation
│   │       ├── tools.ts            # Register actions as MCP tools
│   │       ├── resources.ts        # Wallet config/balance/allowance resources
│   │       └── prompts.ts          # wallet-overview, send-payment prompts
│   ├── cli/                        # @akta/agent-wallet-cli
│   │   ├── src/
│   │   │   ├── index.ts            # CLI entry point and command routing
│   │   │   ├── setup.ts            # Interactive setup wizard
│   │   │   ├── bootstrap.ts        # Load .env and create AgentKit
│   │   │   ├── config-output.ts    # .env and MCP config generation
│   │   │   ├── skill-output.ts     # Claude Code SKILL.md generation
│   │   │   ├── signal.ts           # WebRTC signaling (liquid-auth)
│   │   │   └── commands/
│   │   │       ├── info.ts         # Wallet status
│   │   │       ├── actions.ts      # List actions
│   │   │       └── exec.ts         # Execute action
│   │   └── docker/
│   │       └── docker-compose.yml  # Vault + Pawn services
│   └── signal-server/              # @akta/signal-server (signal.akita.community)
│       ├── src/server.ts           # Socket.IO relay for connect sessions
│       ├── src/index.ts            # Entry point, env config
│       └── Dockerfile              # Production image (build from the repo root)
└── package.json                    # Root monorepo config
```

---

## Environment Variables

Generated by the setup wizard and stored in `.env`:

| Variable | Description |
|----------|-------------|
| `INTERMEZZO_API_URL` | Pawn API base URL (default: `http://localhost:3100`) |
| `INTERMEZZO_VAULT_URL` | Vault API base URL (default: `http://localhost:8200`) |
| `INTERMEZZO_ROLE_ID` | Vault AppRole role ID (secret) |
| `INTERMEZZO_SECRET_ID` | Vault AppRole secret ID (secret) |
| `INTERMEZZO_KEY_NAME` | Agent key name in Vault |
| `WALLET_APP_ID` | ARC-58 wallet application ID |
| `ESCROW_NAME` | Escrow name on the wallet (e.g. `agent:My AI Agent`) |
| `ALGORAND_NETWORK` | Network: `mainnet`, `testnet`, or `localnet` |
| `ALGOD_SERVER` | Algod node URL |
| `ALGOD_TOKEN` | Algod auth token (localnet only) |
| `SIGNAL_SERVER` | Signaling server host for `setup` (default: `signal.akita.community`; use `localhost:3000` with `pnpm signal-server` for local testing) |

The MCP server and CLI resolve the env file in this order:
1. `--env-file` flag (CLI only)
2. `ENV_FILE` environment variable
3. `./.env` in the current directory

---

## Available Plugins

During setup, you choose which plugins to install on the escrow:

| Plugin | Description |
|--------|-------------|
| **Pay** | Send ALGO and ASA payments |
| **Opt In** | Opt into receiving new assets |
| **Social** | Post, follow, and interact on Akita social |
| **Rewards** | Claim staking and participation rewards |
| **Staking** | Stake tokens to earn rewards |
| **DAO** | Participate in DAO governance |
| **Subscriptions** | Enable recurring payments |
| **Marketplace** | List and purchase NFTs |
| **Hyper Swap** | Execute instant token swaps |

---

## Development

### Building

```bash
pnpm install
pnpm build        # Build all packages
pnpm typecheck    # Type-check all packages
pnpm clean        # Remove all dist/ directories
```

### Project Dependencies

The monorepo has specific dependency requirements:

- Each package declares what it imports. `@akta/agent-wallet` takes `@akita-protocol/sdk`, `algosdk` and `@algorandfoundation/algokit-utils` as peer dependencies, using the same ranges as the SDK, so an app shares one copy of each with the SDK. The MCP server and CLI depend on them directly.
- Packages depend on each other with `workspace:^`. Publish with `pnpm publish -r`, which rewrites that to the released version; `npm publish` does not, and the package will not install.
- The `typecheck` script builds core before checking MCP/CLI, since they resolve core from `dist/`

### Testing the connect flow

`packages/cli/test/e2e-signaling.ts` runs the CLI's side of the install handshake against a mock app over a local signaling server, with authenticated v3 messages:

```bash
pnpm signal-server                                  # terminal 1
cd packages/cli && npx tsx test/e2e-signaling.ts    # terminal 2
```

To drive `pnpm setup` by hand without a phone, run `npx tsx packages/cli/test/mock-mobile.ts '<liquid:// URI>'` with the URI printed under the QR code.

### Signal server

`packages/signal-server` is the relay behind `signal.akita.community`. The CLI (offerer) and the Akita app (answerer) each `link` to a room named by the session's `requestId`, and the server forwards `offer-description`, `answer-description`, `offer-candidate` and `answer-candidate` between them until the WebRTC data channel opens. It never sees the QR secret, so it can't read or forge the install request.

A room holds two sockets, a socket links to one room, unlinked sockets are dropped after a minute and every socket after 15 minutes. Messages are capped at 64 KB, events are rate-limited, and connections are capped per client address. Rooms are kept in memory, so run one replica.

```bash
pnpm signal-server                                           # local, on :3000
pnpm --filter @akta/signal-server test
docker build -f packages/signal-server/Dockerfile -t akita-signal .
```

The image listens on port 5000 and answers `GET /` and `GET /healthz` with 200. Set `TRUST_PROXY=true` behind Cloudflare or an ingress so the per-address cap counts real clients (`CF-Connecting-IP`, then `X-Forwarded-For`). Other settings are listed in `packages/signal-server/src/index.ts`.

### Publishing

```bash
pnpm install && pnpm build
pnpm publish -r --access public
```

Use `pnpm publish`, not `npm publish`: only pnpm replaces the `workspace:^` links between packages with real versions.

### Docker Services

To manage Intermezzo services independently:

```bash
# Start services
docker compose -f packages/cli/docker/docker-compose.yml up -d

# Stop services
docker compose -f packages/cli/docker/docker-compose.yml down

# Reset (removes Vault data — will need to re-run setup)
docker compose -f packages/cli/docker/docker-compose.yml down
docker compose -f packages/cli/docker/docker-compose.yml up -d
```

---

## License

See [LICENSE](./LICENSE) for details.
