---
name: akita-agent-wallet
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
```bash
npx @akita-protocol/agent-wallet-cli info --env-file /Users/kylebreeding/akita/agent-wallet/.env
```

### List all available actions with their input schemas
```bash
npx @akita-protocol/agent-wallet-cli actions --env-file /Users/kylebreeding/akita/agent-wallet/.env
```

### Execute an action
```bash
npx @akita-protocol/agent-wallet-cli exec <action-name> '<json-args>' --env-file /Users/kylebreeding/akita/agent-wallet/.env
```

## Available Actions

### Wallet Info
- `get_wallet_balance` — Get the total wallet balance (shared across all escrows)
- `get_escrow_info` — Get escrow app ID, name, and lock status
- `get_allowance_status` — Check remaining spending allowance for an asset on this escrow
- `get_installed_plugins` — List all installed plugins on the wallet
- `list_escrows` — List all escrows on this wallet with names, addresses, and lock status

### Payments
- `send_payment` — Send ALGO or ASA payment from the escrow
- `opt_in_asset` — Opt the escrow into receiving a new asset

### Staking
- `stake_tokens` — Stake tokens in a staking pool
- `withdraw_stake` — Withdraw staked tokens from a pool

### Rewards
- `claim_rewards` — Claim staking and participation rewards

### Swaps
- `create_swap` — Create a new token swap offer
- `accept_swap` — Accept an existing swap offer
- `cancel_swap` — Cancel a swap offer you created

### NFT Marketplace
- `list_nft` — List an NFT for sale on the marketplace
- `purchase_nft` — Purchase a listed NFT
- `delist_nft` — Remove an NFT listing

### Minting
- `mint_asset` — Mint a new asset (NFT or token)

### Auctions
- `place_bid` — Place a bid on an active auction

### Raffles
- `enter_raffle` — Enter a raffle by purchasing tickets

### Social
- `create_post` — Create a post on Akita social
- `follow_user` — Follow another user

### DAO Governance
- `create_proposal` — Create a new DAO proposal
- `vote_proposal` — Vote on an existing DAO proposal

### Polls
- `vote_poll` — Vote on an active poll

### Subscriptions
- `subscribe` — Set up a recurring payment subscription
- `trigger_payment` — Trigger a pending subscription payment

## How the Wallet Works

The wallet is a single smart contract that holds funds shared across all escrows. Each escrow
has its own **allowance** that limits how much it can spend. The escrow account itself only holds
a minimum balance (~0.1 ALGO) and never has spendable funds — the wallet holds them.

- `get_wallet_balance` — total funds in the wallet (shared, not escrow-specific)
- `get_allowance_status` — this escrow's spending limit (the actual cap on what you can spend)

### Funding an action (fundsRequest)

**Always include `fundsRequest`** for any spending action, for the full action amount.
The escrow account never has spendable funds — they must be drawn from the wallet via the
allowance. The SDK automatically calculates and adds network fees on top via simulation.

The `fundsRequest` is an array of `{ "asset": "<id>", "amount": "<base-units>" }` objects.

Before executing, check the `allowance` field from `info` to confirm remaining allowance
covers the action amount. If it doesn't, the action will fail — ask the user to increase
the escrow's allowance.

## Workflow

1. **Always start with `info`** — one call gives you everything: wallet balance, ALGO allowance,
   and all escrow names/addresses. Use the `allowance` field to confirm spending capacity.
2. **Resolve receivers by name**: Use the `escrows` array from `info` to find a matching escrow
   name and get its address. If no escrow matches, ask the user for the Algorand address.
3. **Always include `fundsRequest`** for spending actions, for the full action amount.
4. **Use `actions`** to discover input schemas when you need parameter details
5. **Use `exec`** to run actions — pass arguments as a JSON string
6. All commands output JSON to stdout
7. Errors return `{ "error": "..." }` with exit code 1

## Examples

```bash
# Send 1 ALGO — always include fundsRequest for the full amount
# The SDK adds network fees automatically
npx @akita-protocol/agent-wallet-cli exec send_payment '{"payments":[{"receiver":"ADDR...","amount":"1000000","asset":"0"}],"fundsRequest":[{"asset":"0","amount":"1000000"}]}' --env-file /Users/kylebreeding/akita/agent-wallet/.env

# Check total wallet balance (shared across all escrows)
npx @akita-protocol/agent-wallet-cli exec get_wallet_balance '{"assetIds":["0"]}' --env-file /Users/kylebreeding/akita/agent-wallet/.env

# Check allowance for a non-ALGO asset (info only includes ALGO allowance)
npx @akita-protocol/agent-wallet-cli exec get_allowance_status '{"assetId":"12345"}' --env-file /Users/kylebreeding/akita/agent-wallet/.env
```
