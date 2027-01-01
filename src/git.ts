import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execMutate, execRead } from './exec.js';

/** The remote every slice branch is pushed to / looked up on. */
export const DEFAULT_REMOTE = 'origin';

/**
 * The branch every `kodi tickets start` cuts: the ticket key in lower case under
 * `slice/` (`slice/task-0012`), so a slice is easy to spot in `git branch` and as a
 * PR's `--source`.
 */
export function sliceBranchName(key: string): string {
  return `slice/${key.toLowerCase()}`;
}

/** One piece of a ticket's work: a sub task, a fix of its final review, or the whole. */
export interface PieceOfWork {
  /** The ticket, as `TASK-0012`. */
  key: string;
  /** `ST-NN`, `FIX-NN` or `WHOLE`. */
  ref: string;
}

/** The temporary branch a piece of work is built on. */
export function pieceBranchName({ key, ref }: PieceOfWork): string {
  return `subtask/${key}-${ref}`.toLowerCase();
}

/** The piece of work a temporary branch, or the folder of its worktree, is named after. */
export function pieceOfWorkNamed(name: string): PieceOfWork | undefined {
  const m = /^subtask[/-](task-\d{4})-(st-\d{2,}|fix-\d{2,}|whole)$/.exec(name);
  return m ? { key: m[1].toUpperCase(), ref: m[2].toUpperCase() } : undefined;
}

/**
 * Every git call kodi makes is anchored with `-C <root>` at the project root —
 * the directory `.claude/kodi-dev.yaml` lives under — so running `kodi` from a
 * subdirectory of a configured project still drives the right repository
 * instead of whatever `process.cwd()` happens to be.
 */
export function gitArgs(root: string, args: string[]): string[] {
  return ['git', '-C', root, ...args];
}

/**
 * Fail early, and with an instruction, when the resolved project root is not
 * inside a git work tree. Without this the first real mutation dies on git's own
 * `fatal: not a git repository (or any of the parent directories): .git`, which
 * names no path and suggests no fix — and a dry-run, which never touches git,
 * prints a clean plan right up until the real run fails. This check runs on BOTH
 * paths so the preview predicts the real thing.
 */
export function assertGitRepo(root: string, read: (args: string[]) => string = execRead): void {
  try {
    read(gitArgs(root, ['rev-parse', '--is-inside-work-tree']));
  } catch {
    throw new Error(
      `${root} is not a git repository.\n` +
        `kodi resolves the repository from the project root — the directory holding ` +
        `.claude/kodi-dev.yaml, searched upward from the current directory. Run kodi from ` +
        `inside the git repository (or move .claude/kodi-dev.yaml into it).`,
    );
  }
}

/**
 * True when a local branch with this name already exists — re-running `start`
 * on a ticket that's already underway reuses it instead of failing on
 * `checkout -b`/`worktree add -b`. Any failure (no such branch, not a repo)
 * reads as "does not exist", matching the blanket-catch convention used
 * elsewhere for read failures.
 */
export function branchExists(
  name: string,
  read: (args: string[]) => string = execRead,
  root?: string,
): boolean {
  const args = ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`];
  try {
    read(root ? gitArgs(root, args) : ['git', ...args]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether `remote` already carries this branch — what `az repos pr create
 * --source-branch` actually requires. `undefined` means "could
 * not tell" (no such remote, offline, not a repo): the caller treats that as
 * "don't block", because a false negative here would refuse a perfectly valid PR.
 */
export function remoteBranchExists(
  branch: string,
  root: string,
  read: (args: string[]) => string = execRead,
  remote = DEFAULT_REMOTE,
): boolean | undefined {
  try {
    return read(gitArgs(root, ['ls-remote', '--heads', remote, branch])).trim().length > 0;
  } catch {
    return undefined;
  }
}

/**
 * Publish a slice branch with upstream tracking. Gated by `dryRun` like every
 * other kodi mutation — a push is a remote write, so it only happens with `--yes`.
 */
export function pushSliceBranch(
  branch: string,
  opts: { root: string; dryRun: boolean; remote?: string },
  mutate: typeof execMutate = execMutate,
): void {
  mutate(gitArgs(opts.root, ['push', '-u', opts.remote ?? DEFAULT_REMOTE, branch]), opts.dryRun);
}

/** Where a directory sits in its repository. */
export interface CheckoutLayout {
  /** The top level of this checkout. */
  top: string;
  /** The directory itself, relative to `top`, with a trailing slash; empty at the top. */
  prefix: string;
  /** The git directory of this checkout alone. */
  gitDir: string;
  /** The git directory every worktree shares. */
  commonDir: string;
}

export function checkoutLayout(dir: string, read = execRead): CheckoutLayout {
  const [top, prefix, gitDir, commonDir] = read(
    gitArgs(dir, [
      'rev-parse',
      '--path-format=absolute',
      '--show-toplevel',
      '--show-prefix',
      '--git-dir',
      '--git-common-dir',
    ]),
  ).split(/\r?\n/);
  return { top, prefix, gitDir, commonDir };
}

export interface WorktreeEntry {
  path: string;
  /** The branch checked out there; absent on a detached HEAD. */
  branch?: string;
  bare: boolean;
  locked: boolean;
}

/** Every worktree git knows of, the main checkout first. */
export function listWorktrees(dir: string, read = execRead): WorktreeEntry[] {
  return read(gitArgs(dir, ['worktree', 'list', '--porcelain', '-z']))
    .split('\0\0')
    .filter(Boolean)
    .map((record) => {
      const lines = record.split('\0');
      const value = (name: string) =>
        lines.find((l) => l === name || l.startsWith(`${name} `))?.slice(name.length + 1);
      return {
        path: value('worktree') ?? '',
        branch: value('branch')?.replace(/^refs\/heads\//, ''),
        bare: value('bare') !== undefined,
        locked: value('locked') !== undefined,
      };
    });
}

/** The top level of the main checkout; undefined when the repository has none. */
export function mainCheckout(layout: CheckoutLayout, read = execRead): string | undefined {
  if (layout.gitDir === layout.commonDir) return layout.top;
  const main = listWorktrees(layout.top, read)[0];
  return main && !main.bare && existsSync(join(main.path, '.git')) ? main.path : undefined;
}

/** Whether two paths are the same place, symlinks followed where they can be. */
export function samePath(a: string, b: string): boolean {
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return resolve(p);
    }
  };
  return real(a) === real(b);
}

/**
 * The git directory of the linked worktree at `path`, found from git's own records, so a
 * folder that lost its `.git` file is never taken for part of the checkout around it.
 */
export function worktreeGitDir(commonDir: string, path: string): string | undefined {
  const records = join(commonDir, 'worktrees');
  if (!existsSync(records)) return undefined;
  return readdirSync(records)
    .map((name) => join(records, name))
    .find((dir) => {
      try {
        const link = readFileSync(join(dir, 'gitdir'), 'utf-8').trim();
        return samePath(dirname(resolve(dir, link)), path);
      } catch {
        return false;
      }
    });
}

/**
 * The piece of work whose worktree `dir` is in, from its branch or, while HEAD is off it,
 * from its folder. Undefined in every other checkout.
 */
export function pieceWorktreeAt(dir: string, read = execRead): PieceOfWork | undefined {
  try {
    const { top, gitDir, commonDir } = checkoutLayout(dir, read);
    if (!top || !gitDir || !commonDir || gitDir === commonDir) return undefined;
    return (
      pieceOfWorkNamed(currentBranch(dir, read) ?? '') ??
      pieceOfWorkNamed(top.split(/[\\/]/).pop() ?? '')
    );
  } catch {
    return undefined;
  }
}

/** The branch checked out at `dir`; undefined on a detached HEAD. */
export function currentBranch(dir: string, read = execRead): string | undefined {
  try {
    return read(gitArgs(dir, ['symbolic-ref', '--quiet', '--short', 'HEAD'])).trim() || undefined;
  } catch {
    return undefined;
  }
}

/** Where a branch's worktree lives; `/` is flattened so worktrees never nest. */
export function worktreePathFor(
  branch: string,
  opts: { root: string; worktreesDir: string },
): string {
  return join(opts.root, opts.worktreesDir, branch.replace(/\//g, '-'));
}

export interface StartGitOptions {
  /** Create an isolated worktree instead of checking out the branch in place. */
  worktree: boolean;
  /** Cut this branch instead of {@link sliceBranchName}. */
  branch?: string;
  /** Where worktrees are created, relative to `root` (`BoardConfig.worktreesDir`). */
  worktreesDir: string;
  /** Project root — the directory `.claude/kodi-dev.yaml` lives under. */
  root: string;
  /** Preview only (no `--yes`) — mirrors every other `kodi` mutation. */
  dryRun: boolean;
  /**
   * Base a NEW slice branch on this ref instead of the current HEAD
   * (`BoardConfig.sourceBranch`). Ignored when the slice branch already
   * exists — reusing a branch never changes its base.
   */
  sourceBranch?: string;
  /**
   * Also publish the branch with upstream tracking (`git push -u`). Off by
   * default because a push is a remote write; on, it is what makes the branch
   * usable as a PR head right away (`kodi pr create --source`).
   */
  push?: boolean;
  /**
   * Called with the worktree once it is there, before any push, to make it ready for
   * work. What it throws stops the start there.
   */
  prepare?: (worktreePath: string) => void;
  /** Remote a `push` targets (default {@link DEFAULT_REMOTE}). */
  remote?: string;
}

export interface StartGitResult {
  branch: string;
  /** Set only when `worktree: true`. */
  worktreePath?: string;
  /** Whether the branch was pushed (or, in a dry-run, would be). */
  pushed: boolean;
}

export interface StartGitDeps {
  exists?: typeof branchExists;
  mutate?: typeof execMutate;
  pathExists?: typeof existsSync;
  read?: (args: string[]) => string;
}

/**
 * Cut (or reuse) the slice branch for a ticket — either checked out in the
 * current working tree, or as a separate worktree so another slice can build
 * in parallel without disturbing it. Gated by `dryRun` exactly like every
 * other `kodi` mutation: a dry-run only previews the git command that would
 * run, same as `execMutate` everywhere else.
 */
export function startSliceGit(
  id: string,
  opts: StartGitOptions,
  deps: StartGitDeps = {},
): StartGitResult {
  const exists = deps.exists ?? branchExists;
  const mutate = deps.mutate ?? execMutate;
  const pathExists = deps.pathExists ?? existsSync;
  const read = deps.read ?? execRead;
  // Before anything is previewed OR run: prove we are in a repository, so the
  // failure names the directory and the fix instead of git's bare exit 128.
  assertGitRepo(opts.root, read);
  const branch = opts.branch ?? sliceBranchName(id);
  // Only a brand-new branch has a base to pick — reusing an existing one keeps
  // whatever it already points at, so `sourceBranch` never applies there.
  const newBranchArgs = opts.sourceBranch ? [branch, opts.sourceBranch] : [branch];

  const push = () => {
    if (!opts.push) return false;
    pushSliceBranch(branch, { root: opts.root, dryRun: opts.dryRun, remote: opts.remote }, mutate);
    return true;
  };

  if (!opts.worktree) {
    const already = exists(branch, read, opts.root);
    mutate(
      gitArgs(opts.root, already ? ['checkout', branch] : ['checkout', '-b', ...newBranchArgs]),
      opts.dryRun,
    );
    return { branch, pushed: push() };
  }

  // Flatten the branch's `/` to `-` for the directory name only — the branch
  // itself stays namespaced (`slice/<key>`), but a worktree dir shaped like
  // the branch would nest one worktree per ticket under a shared `slice/`
  // folder, which is not what a flat --worktree layout wants.
  const worktreePath = worktreePathFor(branch, opts);
  if (pathExists(worktreePath)) {
    opts.prepare?.(worktreePath);
    return { branch, worktreePath, pushed: push() };
  }
  const already = exists(branch, read, opts.root);
  mutate(
    gitArgs(
      opts.root,
      already
        ? ['worktree', 'add', worktreePath, branch]
        : ['worktree', 'add', worktreePath, '-b', ...newBranchArgs],
    ),
    opts.dryRun,
  );
  opts.prepare?.(worktreePath);
  return { branch, worktreePath, pushed: push() };
}
