import { AgentKit } from '@akita-protocol/agent-wallet';
/**
 * Resolve the .env file path with priority:
 * 1. Explicit --env-file flag value
 * 2. ENV_FILE environment variable
 * 3. .env in the current working directory
 */
export declare function resolveEnvFile(envFileFlag?: string): string;
/**
 * Load env from the resolved file path, create AlgorandClient + WalletProvider,
 * instantiate all action providers, and return a ready-to-use AgentKit.
 */
export declare function bootstrapAgentKit(envFileFlag?: string): Promise<AgentKit>;
//# sourceMappingURL=bootstrap.d.ts.map