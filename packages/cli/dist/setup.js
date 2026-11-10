/**
 * Main setup orchestrator for the agent wallet CLI.
 *
 * Prompts the developer for configuration, generates an agent key,
 * establishes a liquid-auth connection with the Akita app via QR code,
 * sends an agent-install request, and writes the resulting config.
 */
import { execSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
// Use createRequire to load @akita-protocol/sdk's CJS build, since its ESM build has
// broken extensionless imports that Node.js cannot resolve.
const require = createRequire(import.meta.url);
const { encodeConnectUri } = require('@akita-protocol/sdk/connect');
import { renderQr } from './qr.js';
import { createSignalSession } from './signal.js';
import { writeEnvFile, printMcpConfig } from './config-output.js';
import { writeSkillFile, printSkillInfo } from './skill-output.js';
// ---------------------------------------------------------------------------
// Load .env.local (simple key=value parser, does not override existing env)
// ---------------------------------------------------------------------------
function loadEnvLocal() {
    const __dirname = dirname(fileURLToPath(import.meta.url));
    // Walk up from src/ (or dist/) to the package root
    const envPath = resolve(__dirname, '..', '.env.local');
    try {
        const content = readFileSync(envPath, 'utf-8');
        for (const line of content.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#'))
                continue;
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx === -1)
                continue;
            const key = trimmed.slice(0, eqIdx).trim();
            const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
            if (!(key in process.env)) {
                process.env[key] = value;
            }
        }
    }
    catch {
        // .env.local is optional
    }
}
loadEnvLocal();
const AVAILABLE_PLUGINS = [
    { id: 'payPlugin', label: 'Pay', description: 'Send ALGO and ASA payments', coverFees: true },
    { id: 'optinPlugin', label: 'Opt In', description: 'Opt into receiving new assets', coverFees: true },
    { id: 'socialPlugin', label: 'Social', description: 'Post, follow, and interact on Akita social', coverFees: true },
    { id: 'rewardsPlugin', label: 'Rewards', description: 'Claim staking and participation rewards', coverFees: true },
    { id: 'stakingPlugin', label: 'Staking', description: 'Stake tokens to earn rewards', coverFees: true },
    { id: 'daoPlugin', label: 'DAO', description: 'Participate in DAO governance', coverFees: true },
    { id: 'subscriptionsPlugin', label: 'Subscriptions', description: 'Enable recurring payments', coverFees: true },
    { id: 'marketplacePlugin', label: 'Marketplace', description: 'List and purchase NFTs', coverFees: true },
    { id: 'hyperSwapPlugin', label: 'Hyper Swap', description: 'Execute instant token swaps', coverFees: true },
];
/** Plugins that move ALGO through the escrow and need a spending allowance */
const PLUGINS_NEEDING_ALGO_ALLOWANCE = new Set([
    'payPlugin',
    'stakingPlugin',
    'subscriptionsPlugin',
    'marketplacePlugin',
    'hyperSwapPlugin',
]);
/** Sensible default daily ALGO limits (in whole ALGO) per plugin */
const PLUGIN_ALGO_SUGGESTIONS = {
    payPlugin: 10,
    stakingPlugin: 100,
    subscriptionsPlugin: 5,
    marketplacePlugin: 50,
    hyperSwapPlugin: 50,
};
const DEFAULT_PLUGIN_IDS = ['payPlugin', 'optinPlugin', 'socialPlugin', 'rewardsPlugin'];
// ---------------------------------------------------------------------------
// Signal server config
// ---------------------------------------------------------------------------
const DEFAULT_SIGNAL_SERVER = process.env.SIGNAL_SERVER || 'localhost:3000';
// ---------------------------------------------------------------------------
// Setup flow
// ---------------------------------------------------------------------------
export async function runSetup() {
    console.log();
    console.log(chalk.bold('Akita Agent Wallet Setup'));
    console.log(chalk.dim('Set up an AI agent wallet connected to your Akita app'));
    console.log();
    // -----------------------------------------------------------------------
    // 1. Start Intermezzo Docker services in the background
    // -----------------------------------------------------------------------
    // Check Docker is available before anything else
    try {
        execSync('docker --version', { stdio: 'ignore' });
    }
    catch {
        console.error(chalk.red('Docker is required but was not found. Please install Docker and try again.'));
        process.exit(1);
    }
    const __dirname = dirname(fileURLToPath(import.meta.url));
    const composePath = resolve(__dirname, '..', 'docker', 'docker-compose.yml');
    // Fire-and-forget: docker compose builds + starts while the user answers prompts
    console.log(chalk.dim('Starting Intermezzo services in the background (first run may take a few minutes)...'));
    console.log();
    let dockerError;
    const dockerPromise = new Promise((resolveDocker) => {
        const stderrChunks = [];
        const proc = spawn('docker', ['compose', '-f', composePath, 'up', '-d'], {
            stdio: ['ignore', 'ignore', 'pipe'],
        });
        proc.stderr.on('data', (chunk) => stderrChunks.push(chunk));
        proc.on('close', (code) => {
            if (code !== 0) {
                const stderr = Buffer.concat(stderrChunks).toString().trim();
                dockerError = new Error(stderr || `docker compose up -d exited with code ${code}`);
            }
            resolveDocker();
        });
        proc.on('error', (err) => {
            dockerError = err;
            resolveDocker();
        });
    });
    // -----------------------------------------------------------------------
    // 2. Prompts — run while Docker builds in the background
    // -----------------------------------------------------------------------
    const answers = await prompts([
        {
            type: 'text',
            name: 'agentName',
            message: 'Agent name (max 55 characters)',
            initial: 'My AI Agent',
            validate: (v) => v.length > 55 ? 'Agent name must be 55 characters or fewer' : true,
        },
        {
            type: 'select',
            name: 'network',
            message: 'Network',
            choices: [
                { title: 'Mainnet', value: 'mainnet' },
                { title: 'Testnet', value: 'testnet' },
                { title: 'Localnet', value: 'localnet' },
            ],
            initial: 0,
        },
        {
            type: 'multiselect',
            name: 'pluginIds',
            message: 'Plugins to install',
            choices: AVAILABLE_PLUGINS.map((p) => ({
                title: `${p.label} — ${p.description}`,
                value: p.id,
                selected: DEFAULT_PLUGIN_IDS.includes(p.id),
            })),
            min: 1,
        },
    ], {
        onCancel: () => {
            console.log(chalk.yellow('\nSetup cancelled.'));
            process.exit(0);
        },
    });
    const { agentName, network, pluginIds } = answers;
    const escrowName = `agent:${agentName}`;
    // Configure escrow-level ALGO spending allowance (still during Docker build)
    const selectedNeedAllowance = pluginIds.filter((id) => PLUGINS_NEEDING_ALGO_ALLOWANCE.has(id));
    let escrowAllowances = [];
    if (selectedNeedAllowance.length > 0) {
        const suggestedDefault = Math.max(...selectedNeedAllowance.map((id) => PLUGIN_ALGO_SUGGESTIONS[id] ?? 10));
        console.log();
        console.log(chalk.bold('Spending Allowance'));
        console.log(chalk.dim('This is a shared daily ALGO limit for the escrow (not per-plugin)'));
        console.log();
        const answer = await prompts({
            type: 'text',
            name: 'amount',
            message: `Daily ALGO spending limit for the escrow (in ALGO, 0 to skip)`,
            initial: suggestedDefault.toString(),
        }, {
            onCancel: () => {
                console.log(chalk.yellow('\nSetup cancelled.'));
                process.exit(0);
            },
        });
        const amount = parseFloat(answer.amount);
        if (amount > 0) {
            const microAmount = BigInt(Math.floor(amount * 1_000_000));
            escrowAllowances = [
                {
                    asset: '0',
                    type: 'window',
                    amount: microAmount.toString(),
                    interval: '86400',
                },
            ];
        }
    }
    // -----------------------------------------------------------------------
    // 3. Await Intermezzo readiness (Docker may already be done by now)
    // -----------------------------------------------------------------------
    const dockerSpinner = ora('Waiting for Intermezzo services...').start();
    await dockerPromise;
    if (dockerError) {
        dockerSpinner.fail('Failed to start Intermezzo services');
        console.error(chalk.red(dockerError.message));
        process.exit(1);
    }
    dockerSpinner.succeed('Intermezzo services started');
    // Wait for pawn to be healthy
    const pawnSpinner = ora('Waiting for Pawn API to be ready...').start();
    const pawnUrl = 'http://localhost:3100/docs/';
    const maxWaitMs = 60_000;
    const pollIntervalMs = 2_000;
    const startTime = Date.now();
    let pawnReady = false;
    while (Date.now() - startTime < maxWaitMs) {
        try {
            const res = await fetch(pawnUrl);
            if (res.ok) {
                pawnReady = true;
                break;
            }
        }
        catch {
            // Not ready yet
        }
        await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
    if (!pawnReady) {
        pawnSpinner.fail('Pawn API did not become ready within 60 seconds');
        process.exit(1);
    }
    pawnSpinner.succeed('Pawn API is ready');
    // Initialize Vault and extract credentials.
    // Vault data lives in the container layer (no named volumes) so deleting
    // containers gives a clean slate. Credentials are cached locally so
    // re-runs against the same container skip init.
    const vaultSpinner = ora('Initializing Vault...').start();
    let intermezzoRoleId;
    let intermezzoSecretId;
    const localCredsPath = resolve(composePath, '..', '.vault-credentials.json');
    const dockerEnvPath = resolve(composePath, '..', '.env');
    const resetDocker = async () => {
        execSync(`docker compose -f "${composePath}" down`, { stdio: 'ignore' });
        execSync(`docker compose -f "${composePath}" up -d`, { stdio: 'ignore' });
        const resetStart = Date.now();
        let resetReady = false;
        while (Date.now() - resetStart < maxWaitMs) {
            try {
                const res = await fetch(pawnUrl);
                if (res.ok) {
                    resetReady = true;
                    break;
                }
            }
            catch { /* not ready yet */ }
            await new Promise((r) => setTimeout(r, pollIntervalMs));
        }
        if (!resetReady)
            throw new Error('Pawn did not become ready after Vault reset');
    };
    try {
        // Check if Vault is already initialized
        const vaultStatusRes = await fetch('http://localhost:8200/v1/sys/init');
        const { initialized } = (await vaultStatusRes.json());
        let credsJson;
        let needsReset = false;
        if (initialized) {
            // Vault already initialized — use cached credentials
            if (existsSync(localCredsPath)) {
                credsJson = readFileSync(localCredsPath, 'utf-8').trim();
            }
            // Verify cached creds have manager-level access (signing capability)
            if (credsJson) {
                try {
                    const creds = JSON.parse(credsJson);
                    const authRes = await fetch('http://localhost:8200/v1/auth/approle/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ role_id: creds.role_id, secret_id: creds.secret_id }),
                    });
                    if (authRes.ok) {
                        const authData = (await authRes.json());
                        if (!authData.auth.policies.includes('pawn_managers_policy')) {
                            vaultSpinner.text = 'Cached credentials lack signing capability — resetting...';
                            credsJson = undefined;
                            needsReset = true;
                        }
                    }
                    else {
                        // Credentials no longer valid
                        credsJson = undefined;
                        needsReset = true;
                    }
                }
                catch {
                    credsJson = undefined;
                    needsReset = true;
                }
            }
            if (!credsJson) {
                // Vault is initialized but creds are missing or invalid — unrecoverable
                // without the unseal key. Reset to a clean state.
                needsReset = true;
            }
        }
        if (needsReset) {
            vaultSpinner.text = 'Resetting Vault (stale state detected)...';
            // Remove stale local cache before resetting
            try {
                unlinkSync(localCredsPath);
            }
            catch { /* may not exist */ }
            try {
                unlinkSync(dockerEnvPath);
            }
            catch { /* may not exist */ }
            await resetDocker();
        }
        // If we still don't have creds, Vault is uninitialized — run init
        if (!credsJson) {
            execSync('docker exec akita-pawn yarn run vault:development:init', {
                encoding: 'utf-8',
                stdio: ['ignore', 'pipe', 'pipe'],
                timeout: 60_000,
            });
            credsJson = execSync('docker exec akita-pawn cat /opt/app/manager-role-and-secrets.json', { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        }
        const creds = JSON.parse(credsJson);
        intermezzoRoleId = creds.role_id;
        intermezzoSecretId = creds.secret_id;
        // Cache locally for future runs
        writeFileSync(localCredsPath, JSON.stringify(creds, null, 2) + '\n');
        // Persist credentials for Docker Compose so pawn survives rebuilds
        writeFileSync(dockerEnvPath, `VAULT_ROLE_ID=${intermezzoRoleId}\nVAULT_SECRET_ID=${intermezzoSecretId}\n`);
        vaultSpinner.succeed('Vault initialized — credentials extracted');
    }
    catch (err) {
        vaultSpinner.fail('Failed to initialize Vault');
        const execErr = err;
        console.error(chalk.red(execErr.stderr?.trim() || execErr.message));
        process.exit(1);
    }
    // Restart pawn with real Vault credentials so it can authenticate.
    // The .env file next to docker-compose.yml provides VAULT_ROLE_ID and
    // VAULT_SECRET_ID via Docker Compose variable substitution, so the values
    // persist even if the container is rebuilt later.
    const restartSpinner = ora('Restarting Pawn with Vault credentials...').start();
    try {
        execSync(`docker compose -f "${composePath}" up -d --no-deps pawn`, { stdio: 'ignore' });
        // Wait for pawn to come back up after restart
        const restartStart = Date.now();
        let restarted = false;
        while (Date.now() - restartStart < maxWaitMs) {
            try {
                const res = await fetch(pawnUrl);
                if (res.ok) {
                    restarted = true;
                    break;
                }
            }
            catch { /* not ready yet */ }
            await new Promise((r) => setTimeout(r, pollIntervalMs));
        }
        if (!restarted)
            throw new Error('Pawn did not become ready after restart');
        restartSpinner.succeed('Pawn restarted with Vault credentials');
    }
    catch (err) {
        restartSpinner.fail('Failed to restart Pawn');
        console.error(chalk.red(err.message));
        process.exit(1);
    }
    const intermezzoApiUrl = 'http://localhost:3100';
    const vaultUrl = 'http://localhost:8200';
    // Print configuration summary
    console.log();
    console.log(chalk.bold('Configuration Summary'));
    console.log(chalk.dim(`  Agent:    ${agentName}`));
    console.log(chalk.dim(`  Network:  ${network}`));
    console.log(chalk.dim(`  Escrow:   ${escrowName}`));
    console.log(chalk.dim(`  Plugins:  ${pluginIds.map((id) => AVAILABLE_PLUGINS.find((p) => p.id === id).label).join(', ')}`));
    if (escrowAllowances.length > 0) {
        const a = escrowAllowances[0];
        const amount = (Number(a.type === 'drip' ? a.rate : a.amount) / 1_000_000).toString();
        console.log(chalk.yellow(`  Allowance: ${amount} ALGO/day (escrow-level)`));
    }
    else {
        console.log(chalk.dim('  Allowance: none'));
    }
    console.log();
    // -----------------------------------------------------------------------
    // 2. Create agent key in Intermezzo / Vault
    // -----------------------------------------------------------------------
    const spinner = ora('Authenticating with Vault...').start();
    // 2a. Authenticate to Vault AppRole → get vault_token
    let vaultToken;
    try {
        const authRes = await fetch(`${vaultUrl}/v1/auth/approle/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role_id: intermezzoRoleId, secret_id: intermezzoSecretId }),
        });
        if (!authRes.ok) {
            throw new Error(`Vault auth failed: ${authRes.status} ${authRes.statusText}`);
        }
        const authData = (await authRes.json());
        vaultToken = authData.auth.client_token;
        spinner.succeed('Authenticated with Vault');
    }
    catch (err) {
        spinner.fail('Failed to authenticate with Vault');
        console.error(chalk.red(err.message));
        process.exit(1);
    }
    // 2b. Exchange vault_token for Pawn JWT → get access_token
    const jwtSpinner = ora('Obtaining Pawn access token...').start();
    let accessToken;
    try {
        const signInRes = await fetch(`${intermezzoApiUrl}/v1/auth/sign-in`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vault_token: vaultToken }),
        });
        if (!signInRes.ok) {
            throw new Error(`Pawn sign-in failed: ${signInRes.status} ${signInRes.statusText}`);
        }
        const signInData = (await signInRes.json());
        accessToken = signInData.access_token;
        jwtSpinner.succeed('Obtained Pawn access token');
    }
    catch (err) {
        jwtSpinner.fail('Failed to obtain Pawn access token');
        console.error(chalk.red(err.message));
        process.exit(1);
    }
    // 2c. Create key in Intermezzo
    const keyName = `agent-${agentName}-${Date.now()}`;
    const keySpinner = ora('Creating agent key in Vault...').start();
    let agentAddress;
    try {
        const createRes = await fetch(`${intermezzoApiUrl}/v1/wallet/user`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ user_id: keyName }),
        });
        if (!createRes.ok) {
            throw new Error(`Key creation failed: ${createRes.status} ${createRes.statusText}`);
        }
        const createData = (await createRes.json());
        agentAddress = createData.public_address;
        keySpinner.succeed(`Agent address: ${chalk.cyan(agentAddress)}`);
    }
    catch (err) {
        keySpinner.fail('Failed to create agent key in Vault');
        console.error(chalk.red(err.message));
        process.exit(1);
    }
    // -----------------------------------------------------------------------
    // 3. Connect to signaling server
    // -----------------------------------------------------------------------
    const signalSpinner = ora('Connecting to signaling server...').start();
    let session;
    try {
        session = await createSignalSession(DEFAULT_SIGNAL_SERVER);
        signalSpinner.succeed('Connected to signaling server');
    }
    catch (err) {
        signalSpinner.fail('Failed to connect to signaling server');
        console.error(chalk.red(err.message));
        process.exit(1);
    }
    // -----------------------------------------------------------------------
    // 4. Display QR code
    // -----------------------------------------------------------------------
    const connectUri = encodeConnectUri({
        origin: DEFAULT_SIGNAL_SERVER,
        requestId: session.requestId,
    });
    console.log();
    console.log(chalk.bold('Scan this QR code with your Akita app:'));
    renderQr(connectUri);
    console.log(chalk.dim(`URI: ${connectUri}`));
    console.log();
    // -----------------------------------------------------------------------
    // 5. Wait for peer connection + send request
    // -----------------------------------------------------------------------
    const waitSpinner = ora('Waiting for Akita app to connect...').start();
    // Build plugin entries
    const plugins = pluginIds.map((id) => {
        const preset = AVAILABLE_PLUGINS.find((p) => p.id === id);
        return { id, coverFees: preset.coverFees };
    });
    const request = {
        type: 'agent-install',
        v: 2,
        agent: {
            name: agentName,
            address: agentAddress,
        },
        network,
        escrowName,
        newAgentAccount: true,
        plugins,
        ...(escrowAllowances.length > 0 ? { allowances: escrowAllowances } : {}),
    };
    try {
        // waitForResponse internally waits for data channel open, so we can
        // start listening before sending. Once the channel opens, we send.
        const responsePromise = session.waitForResponse(180_000); // 3 minute timeout
        // The data channel open event fires after WebRTC negotiation.
        // We use a small delay then send the request once channel is ready.
        // The sendRequest method throws if channel isn't open yet, so we
        // poll briefly.
        const sendInterval = setInterval(() => {
            try {
                session.sendRequest(request);
                clearInterval(sendInterval);
                waitSpinner.text = 'Waiting for approval in Akita app...';
            }
            catch {
                // Data channel not open yet, keep polling
            }
        }, 500);
        const response = await responsePromise;
        clearInterval(sendInterval);
        if (!response.success) {
            waitSpinner.fail('Agent installation was rejected');
            console.error(chalk.red(response.type === 'error' ? response.message : 'Unknown error'));
            session.close();
            process.exit(1);
        }
        waitSpinner.succeed('Agent wallet installed successfully!');
        // -----------------------------------------------------------------------
        // 6. Write config
        // -----------------------------------------------------------------------
        const envPath = writeEnvFile({
            intermezzoApiUrl,
            intermezzoVaultUrl: vaultUrl,
            intermezzoRoleId,
            intermezzoSecretId,
            intermezzoKeyName: keyName,
            walletAppId: response.walletAppId,
            escrowName,
            network,
        });
        console.log();
        console.log(chalk.green(`Configuration written to ${envPath}`));
        printMcpConfig(envPath);
        const skillPath = writeSkillFile(envPath, agentName);
        printSkillInfo(skillPath);
        console.log();
        console.log(chalk.bold.green('Setup complete!'));
        console.log();
        console.log(chalk.dim('Your agent wallet is ready. Use the MCP config above for Claude Desktop,'));
        console.log(chalk.dim('or the generated skill file for Claude Code and other bash-capable agents.'));
        session.close();
        // Exit explicitly to prevent @roamhq/wrtc native addon from crashing
        // during Node.js environment teardown (its destructor calls Napi::Error::New
        // after the N-API env is already being torn down).
        process.exit(0);
    }
    catch (err) {
        waitSpinner.fail('Setup failed');
        console.error(chalk.red(err.message));
        session.close();
        process.exit(1);
    }
}
//# sourceMappingURL=setup.js.map