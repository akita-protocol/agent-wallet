import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import chalk from 'chalk'

/**
 * Generate the SKILL.md content for Claude Code.
 */
export function generateSkillContent(envFilePath: string, agentName: string): string {
  const cli = `npx @akta/agent-wallet-cli`
  const envFlag = `--env-file ${envFilePath}`
  const slug = agentName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  return `---
name: ${slug}
description: >
  Akita Agent Wallet — execute Algorand blockchain actions (send payments, stake,
  swap, mint NFTs, manage subscriptions, vote, and more) through a secure escrow wallet.
  Trigger on: wallet, payment, send algo, stake, swap, NFT, mint, auction, raffle, poll,
  DAO, subscribe, rewards, opt-in, balance, escrow, allowance, blockchain, algorand, akita.
---

# Akita Agent Wallet

You have access to an Algorand agent wallet via the CLI. Use it to execute blockchain
actions on behalf of the user through their secure escrow wallet.

## Quick Start

### Check wallet status
\`\`\`bash
${cli} info ${envFlag}
\`\`\`

### List all available actions with their input schemas
\`\`\`bash
${cli} actions ${envFlag}
\`\`\`

### Execute an action
\`\`\`bash
${cli} exec <action-name> '<json-args>' ${envFlag}
\`\`\`

## Available Actions

### Wallet Info
- \`get_wallet_balance\` — Get the total wallet balance (shared across all escrows)
- \`get_escrow_info\` — Get escrow app ID, name, and lock status
- \`get_allowance_status\` — Check remaining spending allowance for an asset on this escrow
- \`get_installed_plugins\` — List all installed plugins on the wallet
- \`list_escrows\` — List all escrows on this wallet with names, addresses, and lock status

### Payments
- \`send_payment\` — Send ALGO or ASA payment from the escrow
- \`opt_in_asset\` — Opt the escrow into receiving a new asset

### Staking
- \`stake_tokens\` — Stake tokens in a staking pool
- \`withdraw_stake\` — Withdraw staked tokens from a pool

### Rewards
- \`claim_rewards\` — Claim staking and participation rewards

### Swaps
- \`create_swap\` — Create a new token swap offer
- \`accept_swap\` — Accept an existing swap offer
- \`cancel_swap\` — Cancel a swap offer you created

### NFT Marketplace
- \`list_nft\` — List an NFT for sale on the marketplace
- \`purchase_nft\` — Purchase a listed NFT
- \`delist_nft\` — Remove an NFT listing

### Minting
- \`mint_asset\` — Mint a new asset (NFT or token)

### Auctions
- \`place_bid\` — Place a bid on an active auction

### Raffles
- \`enter_raffle\` — Enter a raffle by purchasing tickets

### Social
- \`create_post\` — Create a post on Akita social
- \`follow_user\` — Follow another user

### DAO Governance
- \`create_proposal\` — Create a new DAO proposal
- \`vote_proposal\` — Vote on an existing DAO proposal

### Polls
- \`vote_poll\` — Vote on an active poll

### Subscriptions
- \`subscribe\` — Set up a recurring payment subscription
- \`trigger_payment\` — Trigger a pending subscription payment

## How the Wallet Works

The wallet is a single smart contract that holds funds shared across all escrows. Each escrow
has its own **allowance** that limits how much it can spend. The escrow account may or may not
hold funds directly — check the escrow's balance first via \`info\`.

- \`get_wallet_balance\` — total funds in the wallet (shared, not escrow-specific)
- \`get_allowance_status\` — this escrow's spending limit (the actual cap on what you can spend)

### Funding an action (fundsRequest)

Before executing an action that spends funds, compare the escrow's balance (from \`info\`)
against the amount needed:

1. **Escrow has enough balance** — execute the action normally, no fundsRequest needed.
2. **Escrow lacks funds but has allowance** — pass a \`fundsRequest\` in the action args to
   draw the needed amount from the wallet into the escrow, deducting from its allowance.
   The \`fundsRequest\` is an array of \`{ "asset": "<id>", "amount": "<base-units>" }\` objects.
   The amount should be exactly the funds needed for the action — the SDK automatically
   calculates and adds network fees on top via simulation.
3. **Escrow lacks funds AND allowance** — the action will fail. Ask the user to top up the
   wallet or increase the escrow's allowance.

## Workflow

1. **Always start with \`info\`** to check wallet status, then **\`get_allowance_status\`** for ALGO (asset 0)
   to see what this escrow can actually spend. Compare the escrow balance against the action
   amount — if insufficient, include \`fundsRequest\` in the action args.
2. **Resolve receivers by name**: When a receiver is given as a name (e.g. "savings", "main"),
   use \`list_escrows\` to find a matching escrow name and get its address.
   If no escrow matches, use \`follow_user\` address or ask the user for the Algorand address.
3. **Use \`actions\`** to discover input schemas when you need parameter details
4. **Use \`exec\`** to run actions — pass arguments as a JSON string
5. All commands output JSON to stdout
6. Errors return \`{ "error": "..." }\` with exit code 1

## Examples

\`\`\`bash
# Check escrow spending allowance (what this escrow can actually spend)
${cli} exec get_allowance_status '{"assetId":"0"}' ${envFlag}

# List all escrows to find an address by name
${cli} exec list_escrows '{}' ${envFlag}

# Send 1 ALGO — escrow has sufficient balance (no fundsRequest needed)
${cli} exec send_payment '{"payments":[{"receiver":"ADDR...","amount":"1000000","asset":"0"}]}' ${envFlag}

# Send 1 ALGO — escrow lacks funds, use fundsRequest to draw from allowance
# Amount is exactly the payment amount — the SDK adds network fees automatically
${cli} exec send_payment '{"payments":[{"receiver":"ADDR...","amount":"1000000","asset":"0"}],"fundsRequest":[{"asset":"0","amount":"1000000"}]}' ${envFlag}

# Check total wallet balance (shared across all escrows)
${cli} exec get_wallet_balance '{"assetIds":["0"]}' ${envFlag}
\`\`\`
`
}

/**
 * Write the SKILL.md file to the Claude Code skills directory.
 * Returns the absolute path to the written file.
 */
export function writeSkillFile(
  envFilePath: string,
  agentName: string,
  projectDir: string = process.cwd(),
): string {
  const slug = agentName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  // Claude Code loads a project skill from .claude/skills/<name>/SKILL.md
  const skillDir = resolve(projectDir, '.claude', 'skills', slug)
  mkdirSync(skillDir, { recursive: true })

  const skillPath = resolve(skillDir, 'SKILL.md')
  const content = generateSkillContent(envFilePath, agentName)
  writeFileSync(skillPath, content, 'utf-8')

  return skillPath
}

/**
 * Print info about the generated skill file.
 */
export function printSkillInfo(skillPath: string): void {
  console.log()
  console.log(chalk.bold('Claude Code Skill'))
  console.log(`  Generated at: ${chalk.cyan(skillPath)}`)
  console.log(
    chalk.dim(
      '  Claude Code will automatically discover this skill for wallet operations.',
    ),
  )
}
