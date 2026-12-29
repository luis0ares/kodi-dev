import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { legacyArtifactPaths, loadBoardConfig } from './config.js';
import { execRead } from './exec.js';
import {
  changedFiles,
  commandSegments,
  diffBase,
  invokesFullGate,
  loadGateConfig,
  planChecks,
  renderResults,
  repoRoot,
  runChecks,
  runShell,
  type ShellRunner,
} from './gate.js';

/**
 * The deterministic half of kodi's laws: each hook reads the event JSON Claude Code
 * pipes on stdin and answers with an exit code. 0 lets the action through, 2 blocks it
 * with stderr as the reason. A hook with nothing to enforce here exits 0.
 */
export interface HookInput {
  cwd?: string;
  stop_hook_active?: boolean;
  tool_name?: string;
  tool_input?: { command?: string; file_path?: string };
}

export interface HookResult {
  code: 0 | 2;
  stderr?: string;
}

const ALLOW: HookResult = { code: 0 };

export interface HookDeps {
  read?: (args: string[]) => string;
  run?: ShellRunner;
  env?: NodeJS.ProcessEnv;
}

function rootOf(input: HookInput, read: (args: string[]) => string): string | undefined {
  return repoRoot(input.cwd ?? process.cwd(), read);
}

/**
 * Stop: the scoped checks for every path this slice changed. Red continues the turn
 * with the failing output. A turn that changed nothing since the last red is let go,
 * because blocking it again cannot help and would only loop.
 */
export function stopGate(input: HookInput, deps: HookDeps = {}): HookResult {
  const read = deps.read ?? execRead;
  const root = rootOf(input, read);
  if (!root) return ALLOW;
  const cfg = loadGateConfig(root);
  if (!cfg) return ALLOW;
  const files = changedFiles(root, diffBase(root, read), read);
  if (!files.length) return ALLOW;
  const planned = planChecks(cfg.scoped, files, root);
  if (!planned.length) return ALLOW;

  const state = stateFile(root, read);
  const print = fingerprint(root, files, read);
  if (state && existsSync(state) && readFileSync(state, 'utf-8') === print) return ALLOW;

  const results = runChecks(root, planned, deps.run ?? runShell);
  if (results.every((r) => r.code === 0)) {
    if (state) rmSync(state, { force: true });
    return ALLOW;
  }
  if (state) writeFileSync(state, print);
  return {
    code: 2,
    stderr:
      'kodi stop-gate: the scoped checks for the files this slice changed are red. ' +
      'Fix them, or say why they cannot be fixed here.\n' +
      renderResults(results),
  };
}

function stateFile(root: string, read: (args: string[]) => string): string | undefined {
  try {
    return join(
      resolve(root, read(['git', '-C', root, 'rev-parse', '--git-dir']).trim()),
      'kodi-stop-gate',
    );
  } catch {
    return undefined;
  }
}

/** HEAD, the working-tree diff and the content of every changed file. */
function fingerprint(root: string, files: string[], read: (args: string[]) => string): string {
  const h = createHash('sha256');
  try {
    h.update(read(['git', '-C', root, 'rev-parse', 'HEAD']));
  } catch {
    /* no commit yet */
  }
  for (const f of files) {
    h.update(f);
    try {
      h.update(readFileSync(join(root, f)));
    } catch {
      /* vanished between listing and hashing */
    }
  }
  return h.digest('hex');
}

/**
 * PreToolUse Bash: the full gate runs once, in the closing ticket. It passes when
 * KODI_FULL_GATE=1 is in the environment or leads the command; `kodi gate --full
 * --confirm` sets it.
 */
export function guardGate(input: HookInput, deps: HookDeps = {}): HookResult {
  const command = input.tool_input?.command;
  if (!command) return ALLOW;
  const env = deps.env ?? process.env;
  if (env.KODI_FULL_GATE === '1' || /^\s*KODI_FULL_GATE=1\s/.test(command)) return ALLOW;
  const root = rootOf(input, deps.read ?? execRead);
  const cfg = root ? loadGateConfig(root) : undefined;
  if (!cfg || !invokesFullGate(command, cfg)) return ALLOW;
  return {
    code: 2,
    stderr:
      `refused: this is the project's full gate, which only the closing ticket runs ` +
      `(kodi gate --full --confirm). Check this slice with kodi gate --scoped.`,
  };
}

/** Split a shell segment into words, honoring single and double quotes. */
export function shellWords(segment: string): string[] {
  const words: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment))) words.push(m[1] ?? m[2] ?? m[3]);
  return words;
}

interface PushIntent {
  dir?: string;
  force: boolean;
  branches: string[];
}

/** The `git push` calls in a command: where they run, whether they force, and to which branches. */
export function parsePushes(command: string): PushIntent[] {
  const pushes: PushIntent[] = [];
  for (const seg of commandSegments(command)) {
    const w = shellWords(seg.replace(/^rtk\s+/, ''));
    if (w[0] !== 'git') continue;
    let i = 1;
    let dir: string | undefined;
    while (i < w.length && w[i].startsWith('-')) {
      if (w[i] === '-C') dir = w[++i];
      i++;
    }
    if (w[i] !== 'push') continue;
    const rest = w.slice(i + 1);
    const flags = rest.filter((a) => a.startsWith('-'));
    const positional = rest.filter((a) => !a.startsWith('-'));
    const refspecs = positional.slice(1);
    const force =
      flags.some((f) => f === '-f' || f === '--force' || f.startsWith('--force-with-lease')) ||
      refspecs.some((r) => r.startsWith('+'));
    const branches = refspecs.map((r) => {
      const dst = r.replace(/^\+/, '').split(':').pop()!;
      return dst.replace(/^refs\/heads\//, '');
    });
    pushes.push({ dir, force, branches });
  }
  return pushes;
}

/** An autopilot run's branch: a worktree on it holds a running report naming it. */
function isRunningAutopilotBranch(root: string, branch: string, read: (args: string[]) => string) {
  let porcelain = '';
  try {
    porcelain = read(['git', '-C', root, 'worktree', 'list', '--porcelain']);
  } catch {
    return false;
  }
  for (const block of porcelain.split('\n\n')) {
    const path = /^worktree (.+)$/m.exec(block)?.[1];
    if (!path || /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] !== branch) continue;
    const dir = join(path, configuredPaths(path).autopilot);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.md'))) {
      const text = readFileSync(join(dir, f), 'utf-8');
      if (
        /^status:\s*running\s*$/m.test(text) &&
        new RegExp(`^branch:\\s*${branch}\\s*$`, 'm').test(text)
      )
        return true;
    }
  }
  return false;
}

/**
 * PreToolUse Bash: a forced push rewrites history someone may stand on. Only a
 * slice branch or the branch of a running autopilot run may take one.
 */
export function guardPush(input: HookInput, deps: HookDeps = {}): HookResult {
  const command = input.tool_input?.command;
  if (!command) return ALLOW;
  const read = deps.read ?? execRead;
  for (const p of parsePushes(command).filter((x) => x.force)) {
    const cwd = p.dir ? resolve(input.cwd ?? process.cwd(), p.dir) : (input.cwd ?? process.cwd());
    let branches = p.branches.map((b) => (b === 'HEAD' ? '' : b)).filter(Boolean);
    if (!branches.length) {
      try {
        branches = [read(['git', '-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD']).trim()];
      } catch {
        branches = [];
      }
    }
    const root = repoRoot(cwd, read) ?? cwd;
    const bad = branches.find(
      (b) => !b.startsWith('slice/kodi-') && !isRunningAutopilotBranch(root, b, read),
    );
    if (bad !== undefined || !branches.length) {
      return {
        code: 2,
        stderr:
          `refused: a forced push to "${bad ?? 'an unknown branch'}". Only slice/kodi-* ` +
          `branches and a running autopilot run's branch may be force-pushed.`,
      };
    }
  }
  return ALLOW;
}

/** The project's artifact folders; an unreadable config reads as the defaults. */
function configuredPaths(dir: string) {
  try {
    return legacyArtifactPaths(loadBoardConfig(dir));
  } catch {
    return legacyArtifactPaths();
  }
}

/** Whether a document's own header says it is Accepted: YAML frontmatter or a Status line. */
export function isAccepted(text: string): boolean {
  const head = text.split('\n').slice(0, 25).join('\n');
  return /^(?:\*\*)?status(?::\*\*|\*\*:|:)\s*accepted\b/im.test(head);
}

/** PreToolUse Edit|Write: an Accepted ADR, in the configured adr folder, is not edited in place. */
export function guardAdr(input: HookInput, deps: HookDeps = {}): HookResult {
  const file = input.tool_input?.file_path;
  if (!file) return ALLOW;
  const cwd = input.cwd ?? process.cwd();
  const abs = isAbsolute(file) ? file : resolve(cwd, file);
  const root = repoRoot(cwd, deps.read ?? execRead) ?? cwd;
  const rel = relative(root, abs);
  const adr = configuredPaths(root).adr;
  if (!rel.startsWith(`${adr}/`) || !existsSync(abs)) return ALLOW;
  if (!isAccepted(readFileSync(abs, 'utf-8'))) return ALLOW;
  return {
    code: 2,
    stderr:
      `refused: ${rel} is an Accepted ADR. Changing a decision is a new ADR that supersedes ` +
      `it, written as Proposed for the human to accept.`,
  };
}

/** PostToolUse Edit|Write: the formatter CLAUDE.md declares for the edited file. Never blocks. */
export function formatFile(input: HookInput, deps: HookDeps = {}): HookResult {
  const file = input.tool_input?.file_path;
  if (!file) return ALLOW;
  const cwd = input.cwd ?? process.cwd();
  const root = repoRoot(cwd, deps.read ?? execRead);
  const cfg = root ? loadGateConfig(root) : undefined;
  if (!root || !cfg?.format.length) return ALLOW;
  const rel = relative(root, isAbsolute(file) ? file : resolve(cwd, file));
  if (rel.startsWith('..') || !existsSync(join(root, rel))) return ALLOW;
  const run = deps.run ?? runShell;
  for (const p of planChecks(cfg.format, [rel], root)) run(p.command, p.cwd);
  return ALLOW;
}
