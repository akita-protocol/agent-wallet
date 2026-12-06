import type { PayLimitTrees, PayPluginSDK } from '@akita-protocol/sdk/wallet'

type Cached = { revision: bigint; start: bigint; limits: Promise<PayLimitTrees | undefined> }

/**
 * The trees the agent's Pay grant limits it to, for paying with proofs.
 *
 * A Pay grant can carry a policy in Meta naming the addresses it may pay and the assets it may
 * send. Short lists (about 30 addresses) are held in the policy itself and need nothing from the
 * agent. Longer ones are the roots of two merkle trees, with the full lists published (to IPFS) at
 * a URI the policy names; with more than one entry in a tree each payment must carry proofs, so
 * the agent fetches the lists once, checks they rebuild the policy's roots, and keeps the trees
 * until the policy changes. No policy, a list policy, or a Pay deployment that predates policies
 * needs no proofs.
 */
export class PayLimitsResolver {
  private cache = new Map<string, Cached>()

  constructor(private readonly payPlugin: PayPluginSDK) {}

  async forGrant(args: { wallet: bigint; caller: string; escrow: string }): Promise<PayLimitTrees | undefined> {
    let policy: Awaited<ReturnType<PayPluginSDK['readPolicy']>>
    try {
      policy = await this.payPlugin.readPolicy(args)
    } catch (error) {
      // A Pay deployment from before policies has no registry to read: nothing limits it.
      if (error instanceof Error && /no policy registry/.test(error.message)) return undefined
      throw error
    }
    const key = `${args.wallet}:${args.caller}:${args.escrow}`
    if (!policy.exists) {
      this.cache.delete(key)
      return undefined
    }
    const cached = this.cache.get(key)
    if (cached && cached.revision === policy.revision && cached.start === policy.start) return cached.limits

    const limits = this.payPlugin.resolveLimits(args)
    this.cache.set(key, { revision: policy.revision, start: policy.start, limits })
    // A failed fetch isn't kept, so the next payment tries the gateways again.
    limits.catch(() => {
      if (this.cache.get(key)?.limits === limits) this.cache.delete(key)
    })
    return limits
  }
}
