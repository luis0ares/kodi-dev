import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readFileSync,
  readlinkSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import spawn from 'cross-spawn';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { loadBoardConfig } from './config.js';
import { execRead } from './exec.js';
import {
  branchExists,
  currentBranch,
  pieceBranchName,
  pieceWorktreeAt,
  sliceBranchName,
} from './git.js';

/**
 * The project's gate, read from a fenced ```kodi-gate block in `CLAUDE.md`. Prose
 * around the block stays for humans; the block is the part kodi executes, so the
 * scoped checks, the full gate and the formatter are written down once.
 *
 *   ```kodi-gate
 *   full: make ci
 *   heavy: [make gate-backend, make gate-frontend]
 *   scoped:
 *     - name: backend
 *       paths: ['backend/**\/*.py']
 *       cwd: backend
 *       run: uv run ruff check {files} && uv run pytest -q {tests}
 *   format:
 *     - paths: ['backend/**\/*.py']
 *       cwd: backend
 *       run: uv run ruff format {files}
 *   ```
 *
 * `{files}` is every changed path the entry matched, relative to `cwd`, shell-quoted.
 * `{tests}` is the subset whose name looks like a test file.
 */
const CheckSchema = z.object({
  name: z.string().optional(),
  paths: z.array(z.string().min(1)).min(1),
  cwd: z.string().optional(),
  run: z.string().min(1),
});
export type GateCheck = z.infer<typeof CheckSchema>;

export const GateConfigSchema = z.object({
  /** The project's full gate. A human runs it by hand; nothing in the flow does. */
  full: z.string().min(1).optional(),
  /** Read so a block written for kodi 1.x still parses; nothing uses it. */
  heavy: z.array(z.string().min(1)).default([]),
  scoped: z.array(CheckSchema).default([]),
  format: z.array(CheckSchema).default([]),
});
export type GateConfig = z.infer<typeof GateConfigSchema>;

const BLOCK_RE = /```kodi-gate[^\n]*\n([\s\S]*?)```/;

/** The repository the current directory is in: a worktree answers its own top level. */
export function repoRoot(cwd = process.cwd(), read = execRead): string | undefined {
  try {
    return read(['git', '-C', cwd, 'rev-parse', '--show-toplevel']).trim() || undefined;
  } catch {
    return undefined;
  }
}

/** `undefined` when CLAUDE.md is missing or carries no block: there is nothing to enforce. */
export function loadGateConfig(root: string): GateConfig | undefined {
  const path = join(root, 'CLAUDE.md');
  if (!existsSync(path)) return undefined;
  const m = BLOCK_RE.exec(readFileSync(path, 'utf-8'));
  if (!m) return undefined;
  const parsed = GateConfigSchema.safeParse(parseYaml(m[1]) ?? {});
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`CLAUDE.md: the kodi-gate block is invalid:\n${lines.join('\n')}`);
  }
  return parsed.data;
}

/**
 * A glob as a regex: `**` crosses directories, `*` and `?` do not, `{a,b}` alternates.
 * A pattern with no `/` matches the basename at any depth, as in `.gitignore`.
 */
export function globToRegExp(glob: string): RegExp {
  const anchored = glob.includes('/') ? glob.replace(/^\.?\//, '') : `**/${glob}`;
  let re = '';
  for (let i = 0; i < anchored.length; i++) {
    const c = anchored[i];
    if (c === '*') {
      if (anchored[i + 1] === '*') {
        const slash = anchored[i + 2] === '/';
        re += slash ? '(?:.*/)?' : '.*';
        i += slash ? 2 : 1;
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = anchored.indexOf('}', i);
      const alts = anchored.slice(i + 1, end).split(',');
      re += `(?:${alts.map((a) => a.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|')})`;
      i = end;
    } else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function matchesAny(path: string, globs: string[]): boolean {
  return globs.some((g) => globToRegExp(g).test(path));
}

const TEST_FILE_RE = /(^|\/)(tests?\/|__tests__\/)|(^|[._/-])test[._]|[._-](test|spec)\.[^/]+$/;

function shellQuote(s: string): string {
  return /^[A-Za-z0-9_./:@=+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`;
}

export interface PlannedCheck {
  name: string;
  cwd: string;
  command: string;
  files: string[];
}

/**
 * Every scoped entry whose globs match at least one of `paths` (repo-relative), with
 * `{files}` and `{tests}` filled in. An entry that matches nothing does not run.
 */
export function planChecks(checks: GateCheck[], paths: string[], root: string): PlannedCheck[] {
  const planned: PlannedCheck[] = [];
  for (const [i, c] of checks.entries()) {
    const hit = paths.filter((p) => matchesAny(p, c.paths));
    if (!hit.length) continue;
    const cwd = resolve(root, c.cwd ?? '.');
    const rel = hit.map((p) => relative(cwd, resolve(root, p)));
    const tests = rel.filter((p) => TEST_FILE_RE.test(p));
    // A check that names {tests} has nothing to run when no test file changed.
    if (c.run.includes('{tests}') && !c.run.includes('{files}') && !tests.length) continue;
    planned.push({
      name: c.name ?? `check ${i + 1}`,
      cwd,
      command: c.run
        .replaceAll('{files}', rel.map(shellQuote).join(' '))
        .replaceAll('{tests}', tests.map(shellQuote).join(' ')),
      files: hit,
    });
  }
  return planned;
}

/**
 * The branch a checkout is measured against. The worktree of a sub task is measured
 * against its ticket's branch. A slice is measured against `sourceBranch`, else
 * `prTarget`, else the remote's default branch. Whichever resolves first as a ref wins.
 */
export function diffBase(root: string, read = execRead): string | undefined {
  const piece = pieceWorktreeAt(root, read);
  if (piece) {
    const slice = sliceBranchName(piece.key);
    if (!branchExists(slice, read, root)) {
      const branch = currentBranch(root, read) ?? pieceBranchName(piece);
      throw new Error(`${slice} does not exist: nothing to measure ${branch} against`);
    }
    return slice;
  }
  let cfg: { sourceBranch?: string; prTarget?: string } = {};
  try {
    cfg = loadBoardConfig(root);
  } catch {
    /* an unreadable config falls back to the remote's default branch */
  }
  const candidates = [cfg.sourceBranch, cfg.prTarget]
    .filter((b): b is string => Boolean(b))
    .flatMap((b) => [`origin/${b.replace(/^origin\//, '')}`, b]);
  try {
    candidates.push(
      read(['git', '-C', root, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).trim(),
    );
  } catch {
    /* no remote HEAD */
  }
  candidates.push('origin/main', 'origin/master', 'main', 'master');
  for (const ref of candidates) {
    try {
      read(['git', '-C', root, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
      return ref;
    } catch {
      /* try the next one */
    }
  }
  return undefined;
}

/**
 * Every path this slice changed: committed since the merge-base with `base`, plus
 * uncommitted and untracked work. Deleted paths are dropped — there is nothing to check —
 * and so are the paths linked into a worktree from the main checkout.
 */
export function changedFiles(root: string, base: string | undefined, read = execRead): string[] {
  const lines = (args: string[]) => {
    try {
      return read(['git', '-C', root, ...args])
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
    } catch {
      return [];
    }
  };
  const all = new Set<string>([
    ...(base ? lines(['diff', '--name-only', `${base}...HEAD`]) : []),
    ...lines(['diff', '--name-only', 'HEAD']),
    ...lines(['ls-files', '--others', '--exclude-standard']).filter((p) => !isLinkedIn(root, p)),
  ]);
  return [...all].filter((p) => existsSync(join(root, p))).sort();
}

/** Whether an untracked path of a linked worktree is a link out of it. */
function isLinkedIn(root: string, path: string): boolean {
  try {
    const at = join(root, path);
    if (!lstatSync(at).isSymbolicLink() || !lstatSync(join(root, '.git')).isFile()) return false;
    const to = readlinkSync(at);
    return isAbsolute(to) && relative(root, to).startsWith('..');
  } catch {
    return false;
  }
}

/** Keep the tail: the failing assertion is at the end, and output is context someone pays for. */
export function truncate(text: string, lines = 60): string {
  const all = text.trimEnd().split('\n');
  if (all.length <= lines) return all.join('\n');
  return [`… ${all.length - lines} lines cut`, ...all.slice(-lines)].join('\n');
}

export interface CheckResult extends PlannedCheck {
  code: number;
  output: string;
}

export type ShellRunner = (
  command: string,
  cwd: string,
  env?: NodeJS.ProcessEnv,
) => { code: number; output: string };

export const runShell: ShellRunner = (command, cwd, env) => {
  const r = spawn.sync('sh', ['-c', command], {
    cwd,
    encoding: 'utf-8',
    env: env ?? process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
};

const sleeper = new Int32Array(new SharedArrayBuffer(4));

/** Whether a process runs, whoever owns it. */
export function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * One test process per repository at a time, across every worktree: the lock lives
 * in the common git dir, which all worktrees share. Parallel builds still edit in
 * parallel; only their checks queue. A lock whose holder died is taken over.
 */
export function withGateLock<T>(root: string, fn: () => T, read = execRead): T {
  let dir: string;
  try {
    dir = resolve(root, read(['git', '-C', root, 'rev-parse', '--git-common-dir']).trim());
  } catch {
    return fn();
  }
  const path = join(dir, 'kodi-gate.lock');
  for (;;) {
    try {
      const fd = openSync(path, 'wx');
      writeSync(fd, String(process.pid));
      closeSync(fd);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') return fn();
      const holder = Number(readFileSync(path, 'utf-8').trim());
      if (!holder || !pidAlive(holder)) {
        try {
          unlinkSync(path);
        } catch {
          /* another waiter took it over first */
        }
        continue;
      }
      Atomics.wait(sleeper, 0, 0, 500);
    }
  }
  try {
    return fn();
  } finally {
    try {
      unlinkSync(path);
    } catch {
      /* already gone */
    }
  }
}

/** Run planned checks one after the other, under the repository's gate lock. */
export function runChecks(
  root: string,
  planned: PlannedCheck[],
  run: ShellRunner = runShell,
  env?: NodeJS.ProcessEnv,
): CheckResult[] {
  if (!planned.length) return [];
  return withGateLock(root, () => planned.map((p) => ({ ...p, ...run(p.command, p.cwd, env) })));
}

/** One line per check, then the tail of each failing one. */
export function renderResults(results: CheckResult[]): string {
  const head = results.map((r) => `${r.code === 0 ? 'ok  ' : 'FAIL'}  ${r.name}: ${r.command}`);
  const tails = results
    .filter((r) => r.code !== 0)
    .map((r) => `\n--- ${r.name} (exit ${r.code})\n${truncate(r.output)}`);
  return [...head, ...tails].join('\n');
}

/** A command, split on shell separators, with leading `VAR=value` assignments dropped. */
export function commandSegments(command: string): string[] {
  return command
    .split(/&&|\|\||;|\||\n/)
    .map((s) =>
      s
        .trim()
        .replace(/^[({\s]+/, '')
        .replace(/[)}\s]+$/, '')
        .replace(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S*\s+)+/, ''),
    )
    .filter(Boolean);
}
