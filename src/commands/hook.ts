import { readFileSync } from 'node:fs';
import { Command } from 'commander';
import { ORCHESTRATOR_BOOTSTRAP } from '../bootstrap.js';
import {
  formatFile,
  guardAdr,
  guardGate,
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
      const payload = {
        hookSpecificOutput: {
          hookEventName: 'SessionStart',
          additionalContext: ORCHESTRATOR_BOOTSTRAP,
        },
      };
      process.stdout.write(JSON.stringify(payload));
    });

  const handlers: Array<[string, string, (input: HookInput) => HookResult]> = [
    ['stop-gate', 'Stop: run the scoped checks for what this slice changed', stopGate],
    ['guard-gate', 'PreToolUse Bash: refuse the full gate outside the closing ticket', guardGate],
    ['guard-push', 'PreToolUse Bash: refuse a forced push off a kodi branch', guardPush],
    ['guard-adr', 'PreToolUse Edit|Write: refuse an edit to an Accepted ADR', guardAdr],
    ['format', "PostToolUse Edit|Write: run the project's formatter on the file", formatFile],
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

/** The event JSON on stdin; an empty or unreadable payload reads as no input. */
function readInput(): HookInput {
  try {
    return JSON.parse(readFileSync(0, 'utf-8') || '{}') as HookInput;
  } catch {
    return {};
  }
}
