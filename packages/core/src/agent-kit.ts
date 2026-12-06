import type { AlgorandClient } from '@algorandfoundation/algokit-utils/types/algorand-client'
import type { NetworkAppIds } from '@akita-protocol/sdk'
import { WalletSDK } from '@akita-protocol/sdk/wallet'
import type { AgentKitConfig } from './types.js'
import type { WalletProvider } from './wallet-provider/types.js'
import type { Action, ActionProvider } from './action-providers/types.js'

export class AgentKit {
  readonly walletAppId: bigint
  readonly escrowName: string
  readonly walletProvider: WalletProvider
  readonly algorand: AlgorandClient
  readonly wallet: WalletSDK
  readonly networkAppIds?: NetworkAppIds

  private actionProviders: ActionProvider[]
  private actionsCache: Action[] | null = null

  private constructor(
    config: AgentKitConfig,
    wallet: WalletSDK,
    actionProviders: ActionProvider[],
  ) {
    this.walletAppId = config.walletAppId
    this.escrowName = config.escrowName
    this.walletProvider = config.walletProvider
    this.algorand = config.algorand
    this.wallet = wallet
    this.networkAppIds = config.networkAppIds
    this.actionProviders = actionProviders
  }

  /** Async factory that validates the escrow and initializes all providers */
  static async from(config: AgentKitConfig): Promise<AgentKit> {
    const { walletAppId, walletProvider, algorand, actionProviders = [] } = config

    // Get agent address and signer from the wallet provider
    const agentAddress = await walletProvider.getAddress()
    const agentSigner = walletProvider.getSigner()

    // Instantiate WalletSDK with the agent's signer as default
    const wallet = new WalletSDK({
      factoryParams: {
        appId: walletAppId,
        defaultSender: agentAddress,
        defaultSigner: agentSigner,
      },
      algorand,
    })

    // Validate the escrow exists on the wallet (box read — no funded sender needed)
    const escrows = await wallet.getEscrows()
    if (!escrows.has(config.escrowName)) {
      throw new Error(
        `Escrow "${config.escrowName}" not found on wallet ${walletAppId}. ` +
          `The wallet admin must create this escrow before the agent can use it.`,
      )
    }

    const kit = new AgentKit(config, wallet, actionProviders)

    // Initialize action providers — skip any that fail (e.g. missing plugin app IDs on localnet)
    const initialized: ActionProvider[] = []
    for (const provider of actionProviders) {
      try {
        await provider.initialize(kit)
        initialized.push(provider)
      } catch {
        // Provider unavailable (e.g. plugin not deployed) — skip it
      }
    }
    kit.actionProviders = initialized

    return kit
  }

  /**
   * The account the escrow spends from: the escrow's own address, or the wallet's controlled
   * address when the agent has no named escrow. Plugins act as this account, so it is the one
   * that holds funds, opts in to assets and appears in lists such as HyperSwap participants.
   */
  async getSpendingAddress(): Promise<string> {
    if (this.escrowName === '') return this.getWalletAddress()
    return (await this.wallet.getEscrow(this.escrowName)).address.toString()
  }

  /** The wallet's main (controlled) account, which holds the funds allowances draw from. */
  async getWalletAddress(): Promise<string> {
    const controlled = await this.wallet.client.state.global.controlledAddress()
    if (!controlled) throw new Error(`Wallet ${this.walletAppId} has no controlled address`)
    return controlled.toString()
  }

  /** Get all actions from all registered providers */
  getActions(): Action[] {
    if (this.actionsCache) return this.actionsCache

    this.actionsCache = this.actionProviders.flatMap((provider) =>
      provider.getActions(),
    )

    return this.actionsCache
  }

  /** Find an action by name */
  getAction(name: string): Action | undefined {
    return this.getActions().find((action) => action.name === name)
  }

  /** Validate inputs and execute an action by name */
  async executeAction(
    name: string,
    args: Record<string, unknown>,
  ): Promise<string> {
    const action = this.getAction(name)
    if (!action) {
      throw new Error(
        `Action "${name}" not found. Available actions: ${this.getActions().map((a) => a.name).join(', ')}`,
      )
    }

    // Validate inputs against the Zod schema
    const parsed = action.inputSchema.safeParse(args)
    if (!parsed.success) {
      throw new Error(
        `Invalid args for action "${name}": ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      )
    }

    return action.execute(parsed.data as Record<string, unknown>)
  }
}
