#!/usr/bin/env node
"use strict";
function parseArgs(argv) {
    const args = argv.slice(2);
    let envFile;
    const rest = [];
    let command = '';
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--env-file' && i + 1 < args.length) {
            envFile = args[++i];
        }
        else if (!command) {
            command = args[i];
        }
        else {
            rest.push(args[i]);
        }
    }
    return { command: command || 'setup', envFile, rest };
}
async function main() {
    const { command, envFile, rest } = parseArgs(process.argv);
    switch (command) {
        case 'setup': {
            const { runSetup } = await import('./setup.js');
            await runSetup();
            break;
        }
        case 'actions': {
            const { runActions } = await import('./commands/actions.js');
            await runActions(envFile);
            break;
        }
        case 'exec': {
            const actionName = rest[0];
            const jsonArgs = rest[1] || '{}';
            if (!actionName) {
                throw new Error('Usage: akita-agent-wallet exec <action-name> [json-args] [--env-file <path>]');
            }
            const { runExec } = await import('./commands/exec.js');
            await runExec(actionName, jsonArgs, envFile);
            break;
        }
        case 'info': {
            const { runInfo } = await import('./commands/info.js');
            await runInfo(envFile);
            break;
        }
        default:
            throw new Error(`Unknown command: ${command}\n` +
                'Usage: akita-agent-wallet <setup|actions|exec|info> [--env-file <path>]');
    }
}
main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.log(JSON.stringify({ error: message }));
    process.exit(1);
});
//# sourceMappingURL=index.js.map