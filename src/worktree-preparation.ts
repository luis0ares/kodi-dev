import { existsSync, lstatSync, mkdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import spawn from 'cross-spawn';
import type { WorktreeSettings } from './config.js';
import { Refused } from './spec/lifecycle.js';

/** The file, in a worktree's own git directory, that says its preparation finished. */
const PREPARED_MARK = 'kodi-prepared';

export const isPrepared = (gitDir: string): boolean => existsSync(join(gitDir, PREPARED_MARK));
export const preparedMark = (gitDir: string): string => join(gitDir, PREPARED_MARK);

/** Runs one command in the shell, its output shown as it comes; returns how it exited. */
export type CommandRunner = (command: string, cwd: string) => number | string;

/** Everything a command prints goes to stderr, so stdout holds only what kodi answers. */
const runCommand: CommandRunner = (command, cwd) => {
  const r = spawn.sync('sh', ['-c', command], { cwd, stdio: ['ignore', 2, 2] });
  if (r.error) return r.error.message;
  return r.status ?? r.signal ?? 1;
};

export interface Preparation {
  /** What the worktree is for, as a failure names it. */
  label: string;
  /** The project root inside the worktree. */
  root: string;
  /** The project root of the main checkout, where the linked paths are. */
  mainRoot: string;
  /** The worktree's own git directory; absent in a dry run that has not cut it. */
  gitDir?: string;
  settings: WorktreeSettings;
  dryRun: boolean;
}

/** Whether there is anything at `path`, a dangling link included. */
export function somethingAt(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Link the configured paths into a worktree and run its commands, in order, then mark it
 * as prepared. Stops at the first that fails and leaves the worktree unmarked. Does
 * nothing in a worktree already prepared.
 */
export function prepareWorktree(p: Preparation, run: CommandRunner = runCommand): void {
  if (p.gitDir && isPrepared(p.gitDir)) return;
  const say = (line: string) =>
    process.stderr.write(p.dryRun ? `[dry-run] ${line}\n` : `${line}\n`);
  const fail = (reason: string) => new Refused(`cannot prepare ${p.label}: ${reason}`);

  for (const link of p.settings.links) {
    const source = join(p.mainRoot, link);
    const target = join(p.root, link);
    if (!existsSync(source)) {
      if (!p.settings.linksListed) continue;
      throw fail(`worktreeLinks names ${link}, which does not exist in ${p.mainRoot}`);
    }
    if (somethingAt(target)) continue;
    say(`link ${link} → ${source}`);
    if (p.dryRun) continue;
    try {
      mkdirSync(dirname(target), { recursive: true });
      symlinkSync(source, target, statSync(source).isDirectory() ? 'junction' : 'file');
    } catch (e) {
      throw fail(`${link} could not be linked: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  for (const command of p.settings.commands) {
    say(`run ${command}`);
    if (p.dryRun) continue;
    const code = run(command, p.root);
    if (code !== 0) throw fail(`"${command}" exited ${code}`);
  }
  if (!p.dryRun && p.gitDir) writeFileSync(preparedMark(p.gitDir), '');
}
