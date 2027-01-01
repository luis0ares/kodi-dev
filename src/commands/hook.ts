import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import { orchestratorBootstrap } from '../bootstrap.js';
import { artifactPaths, loadBoardConfig, stateFilePath, findProjectRoot } from '../config.js';
import { existsSync } from 'node:fs';
import { version as KODI_VERSION } from '../../package.json';
import {
  approvalHook,
  formatFile,
  guardAdr,
  guardApproval,
  guardPush,
  stopGate,
  type HookInput,
  type HookResult,
} from '../hooks.js';

/**
 * `kodi hook <event>` — what a Claude Code hook runs. `kodi init` wires each one, so
 * hook logic is versioned and tested with the CLI instead of living in loose scripts
 * that drift from the kodi that installed them.
 */
export function registerHookCommand(program: Command) {
  const hook = program.command('hook').description('Claude Code hook handlers (internal)');

  hook
    .command('session-start')
    .description('Emit the orchestrator bootstrap as SessionStart additionalContext')
    .action(() => {
      const input = readInput();
      const payload = {
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: sessionContext(input.cwd ?? process.cwd()),
        },
      };
      process.stdout.write(JSON.stringify(payload));
    });

  const handlers: Array<[string, string, (input: HookInput) => HookResult]> = [
    ['stop-gate', 'Stop: run the scoped checks for what this slice changed', stopGate],
    [
      'guard-push',
      'PreToolUse Bash: refuse a forced push off a slice branch, or a command naming the approval store',
      guardPush,
    ],
    [
      'guard-adr',
      'PreToolUse Edit|Write: refuse an edit to an ADR in force, or a write into the approval store',
      guardAdr,
    ],
    ['format', "PostToolUse Edit|Write: run the project's formatter on the file", formatFile],
    [
      'guard-approval',
      'PreToolUse AskUserQuestion: refuse an approval question pre-answered, not in format or wrong about what it reaches',
      guardApproval,
    ],
    [
      'approval',
      "PostToolUse AskUserQuestion: record or withdraw an approval from the human's answer",
      approvalHook,
    ],
  ];
  for (const [name, description, handler] of handlers) {
    hook
      .command(name)
      .description(description)
      .action(() => {
        const result = handler(readInput());
        if (result.stderr) process.stderr.write(result.stderr + '\n');
        process.exitCode = result.code;
      });
  }

  return hook;
}

/** The bootstrap for the project at `cwd`; an unreadable config falls back to the defaults. */
export function sessionContext(cwd: string, running = KODI_VERSION): string {
  const root = findProjectRoot(cwd);
  if (!existsSync(stateFilePath(root))) return orchestratorBootstrap();
  try {
    const cfg = loadBoardConfig(root);
    return orchestratorBootstrap(artifactPaths(cfg), { project: cfg.kodiVersion, running });
  } catch {
    return orchestratorBootstrap();
  }
}

/** The event JSON on stdin; an empty or unreadable payload reads as no input. */
function readInput(): HookInput {
  // A hook always gets a pipe; a terminal means a human ran it by hand, with no event.
  if (process.stdin.isTTY) return {};
  try {
    return JSON.parse(readFileSync(0, 'utf-8') || '{}') as HookInput;
  } catch {
    return {};
  }
}
