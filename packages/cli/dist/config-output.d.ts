export interface EnvConfig {
    intermezzoApiUrl: string;
    intermezzoVaultUrl: string;
    intermezzoRoleId: string;
    intermezzoSecretId: string;
    intermezzoKeyName: string;
    walletAppId: string;
    escrowName: string;
    network: string;
}
/** Write a .env file with the agent wallet configuration. */
export declare function writeEnvFile(config: EnvConfig, dir?: string): string;
/** Generate the MCP server config block for claude_desktop_config.json. */
export declare function generateMcpConfig(envFilePath: string): string;
/** Print the MCP server config block and instructions. */
export declare function printMcpConfig(envFilePath: string): void;
//# sourceMappingURL=config-output.d.ts.map