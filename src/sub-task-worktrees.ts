import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import {
  DEFAULT_WORKTREES_DIR,
  engineersOf,
  worktreeSettings,
  type BoardConfig,
  type WorktreeSettings,
} from './config.js';
import { withFileLock } from './checkout-lock.js';
import { execTry, type TriedCommand } from './exec.js';
import {
  assertGitRepo,
  branchExists,
  checkoutLayout,
  currentBranch,
  gitArgs,
  listWorktrees,
  mainCheckout,
  pieceBranchName,
  pieceOfWorkNamed,
  samePath,
  sliceBranchName,
  worktreeGitDir,
  worktreePathFor,
  type CheckoutLayout,
  type PieceOfWork,
  type WorktreeEntry,
} from './git.js';
import { isSettled, subTaskId, unsettledDependencies } from './providers/sub-tasks.js';
import type { TicketView } from './providers/types.js';
import { writeFileAtomic } from './spec/files.js';
import { Refused } from './spec/lifecycle.js';
import {
  isPrepared,
  preparedMark,
  prepareWorktree,
  somethingAt,
  type CommandRunner,
} from './worktree-preparation.js';

/** In the worktree's git directory: its removal was decided, and it may be half gone. */
const REMOVING_MARK = 'kodi-removing';
/** In the ticket checkout's git directory: the merge under way, to undo it after a crash. */
const MERGE_JOURNAL = 'kodi-merge.json';
/** In the same directory: held by the one merge that runs in the checkout. */
const MERGE_LOCK = join('kodi', 'merge.lock');
/** The trailer of a squash commit: `<key>/<ref> <merged commit>`. */
const TRAILER = 'Kodi-Subtask';

const ABSENT_MODE = '000000';
const SYMLINK_MODE = '120000';
const GITLINK_MODE = '160000';

export type PieceState = 'unprepared' | 'open' | 'detached' | 'merged';

/** One piece of work as `list` tells it. */
export interface PieceListing {
  ref: string;
  state: PieceState;
  branch?: string;
  path?: string;
  tip?: string;
  uncommitted?: boolean;
}

/** The checkout a command runs in, with where its worktrees go and how they are prepared. */
interface Repo extends CheckoutLayout {
  /** The project root in this checkout. */
  root: string;
  mainTop: string;
  /** The project root of the main checkout. */
  mainRoot: string;
  worktreesDir: string;
  settings: WorktreeSettings;
}

interface LinkedWorktree extends WorktreeEntry {
  gitDir?: string;
}

interface Piece extends PieceOfWork {
  branch: string;
  /** Where its worktree is, or would be cut. */
  path: string;
  tip?: string;
  worktree?: LinkedWorktree;
}

interface MergedPiece {
  /** The squash commit on the ticket branch. */
  commit: string;
  /** The commit of the temporary branch it holds. */
  sha: string;
}

const short = (sha: string) => sha.slice(0, 7);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

function tryGit(dir: string, args: string[], input?: string): TriedCommand {
  return execTry(gitArgs(dir, args), input);
}

/** The output of a git command; throws with what git said when it fails. */
function git(dir: string, args: string[], input?: string): string {
  const r = tryGit(dir, args, input);
  if (r.code !== 0) throw new Error(reasonOf(r));
  return r.stdout;
}

/** Why a git command failed: the end of what it, or a hook it ran, printed. */
function reasonOf(r: TriedCommand): string {
  const text = [r.stdout, r.stderr].map((s) => s.trim()).filter(Boolean);
  return text.join('\n').split('\n').slice(-20).join('\n') || `git exited ${r.code}`;
}

const list0 = (text: string) => text.split('\0').filter(Boolean);

export function openRepo(root: string, cfg: BoardConfig): Repo {
  assertGitRepo(root);
  const layout = checkoutLayout(root);
  const mainTop = mainCheckout(layout);
  if (!mainTop)
    throw new Refused('sub task worktrees need a main checkout: this repository is bare');
  return {
    ...layout,
    root,
    mainTop,
    mainRoot: join(mainTop, layout.prefix),
    worktreesDir: cfg.worktreesDir ?? DEFAULT_WORKTREES_DIR,
    settings: worktreeSettings(cfg),
  };
}

/** The piece of work a reference names, in any case and padded or not. */
export function pieceRef(key: string, given: string): string {
  const ref = subTaskId(given).replace(
    /^FIX-?0*(\d+)$/,
    (_, n: string) => `FIX-${n.padStart(2, '0')}`,
  );
  if (!/^(?:(?:ST|FIX)-(?!00$)\d{2,}|WHOLE)$/.test(ref)) throw unknownRef(key, given);
  return ref;
}

const unknownRef = (key: string, ref: string) => new Refused(`${key} has no sub task ${ref}`);

/** Refuse when this checkout is not the one of the ticket's branch. */
function assertTicketCheckout(repo: Repo, key: string): void {
  const slice = sliceBranchName(key);
  if (!branchExists(slice, undefined, repo.root)) {
    throw new Refused(`${slice} does not exist: start ${key} first`);
  }
  if (currentBranch(repo.root) === slice) return;
  const at = listWorktrees(repo.root).find((w) => w.branch === slice)?.path;
  throw new Refused(
    `run this in the checkout of ${slice}: ${at ?? 'it is checked out nowhere, switch to it first'}`,
  );
}

function readPiece(repo: Repo, work: PieceOfWork, entries = listWorktrees(repo.root)): Piece {
  const branch = pieceBranchName(work);
  const planned = worktreePathFor(branch, { root: repo.mainRoot, worktreesDir: repo.worktreesDir });
  const entry =
    entries.find((w) => w.branch === branch) ?? entries.find((w) => samePath(w.path, planned));
  const tip = tryGit(repo.root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]);
  return {
    ...work,
    branch,
    path: entry?.path ?? planned,
    ...(tip.code === 0 ? { tip: tip.stdout.trim() } : {}),
    ...(entry
      ? { worktree: { ...entry, gitDir: worktreeGitDir(repo.commonDir, entry.path) } }
      : {}),
  };
}

/** Each piece of work whose squash commit is on the ticket branch, by reference. */
function mergedPieces(repo: Repo, key: string): Map<string, MergedPiece> {
  const out = new Map<string, MergedPiece>();
  const slice = sliceBranchName(key);
  if (!branchExists(slice, undefined, repo.root)) return out;
  const log = git(repo.root, [
    'log',
    '-z',
    '--no-show-signature',
    '--fixed-strings',
    `--grep=${TRAILER}: ${key}/`,
    '--format=%H%n%B',
    `refs/heads/${slice}`,
    '--',
  ]);
  for (const entry of list0(log)) {
    const [commit, ...body] = entry.split('\n');
    for (const [ref, sha] of trailersIn(body.join('\n'), key)) {
      if (!out.has(ref)) out.set(ref, { commit, sha });
    }
  }
  return out;
}

function trailersIn(message: string, key: string): Array<[string, string]> {
  const re = new RegExp(
    `^${TRAILER}: ${key}/(ST-\\d+|FIX-\\d+|WHOLE) ([0-9a-f]{40,64})\\s*$`,
    'gm',
  );
  return [...message.matchAll(re)].map((m) => [m[1], m[2]]);
}

interface StatusEntry {
  /** The two letters git gives the index and the file. */
  code: string;
  /** Relative to the top of the checkout. */
  path: string;
}

/**
 * What a checkout has that is not committed, untracked files included, without the paths
 * linked into it. `gitDir` is given for a worktree whose `.git` file may be gone.
 */
function uncommitted(repo: Repo, top: string, gitDir?: string): StatusEntry[] {
  return allUncommitted(top, gitDir).filter((e) => !isLinkHere(repo, top, e.path));
}

function allUncommitted(top: string, gitDir?: string): StatusEntry[] {
  const out = git(top, [
    '--no-optional-locks',
    ...(gitDir ? [`--git-dir=${gitDir}`, `--work-tree=${top}`] : []),
    'status',
    '--porcelain',
    '-z',
    '--no-renames',
    '--untracked-files=all',
    '--ignore-submodules=none',
  ]);
  return list0(out).map((e) => ({ code: e.slice(0, 2), path: e.slice(3) }));
}

/** Whether `path` of a worktree is a link to the same path of the main checkout. */
function isLinkHere(repo: Repo, top: string, path: string): boolean {
  const at = join(top, path);
  if (!somethingAt(at) || !lstatSync(at).isSymbolicLink()) return false;
  return resolve(dirname(at), readlinkSync(at)) === join(repo.mainTop, path);
}

const isFolder = (path: string) => somethingAt(path) && lstatSync(path).isDirectory();

interface Change {
  path: string;
  oldMode: string;
  newMode: string;
  blob: string;
}

/** Every path that differs between two commits or trees. */
function changesBetween(repo: Repo, from: string, to: string): Change[] {
  const args = ['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', from, to];
  const fields = list0(git(repo.top, args));
  const out: Change[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [oldMode, newMode, , blob] = fields[i].slice(1).split(' ');
    out.push({ path: fields[i + 1], oldMode, newMode, blob });
  }
  return out;
}

const posixPath = (p: string) => p.replace(/\\/g, '/');

/** A path of the project, relative to the top of its repository. */
const fromTop = (repo: Repo, path: string) => posix.join(repo.prefix, posixPath(path));

/** The first changed path that is there only because it was linked into the worktree. */
function linkedPathIn(repo: Repo, changes: Change[], base: string): string | undefined {
  const added = changes.filter((c) => c.oldMode === ABSENT_MODE);
  // A path the ticket branch already tracks is never linked, so changing it is real work.
  const links = repo.settings.links
    .map((l) => fromTop(repo, l))
    .filter((l) => !git(repo.top, ['--literal-pathspecs', 'ls-tree', '-z', base, '--', l]));
  return added.find(
    (c) =>
      links.some((l) => c.path === l || c.path.startsWith(`${l}/`)) ||
      (c.newMode === SYMLINK_MODE &&
        git(repo.top, ['cat-file', 'blob', c.blob]) === join(repo.mainTop, c.path)),
  )?.path;
}

function pieceState(piece: Piece, merged: boolean): PieceState {
  if (merged) return 'merged';
  const { worktree } = piece;
  if (!worktree || !existsSync(worktree.path)) return 'detached';
  return worktree.gitDir && isPrepared(worktree.gitDir) ? 'open' : 'unprepared';
}

function listingOf(repo: Repo, piece: Piece, merged: boolean): PieceListing {
  const { worktree, tip } = piece;
  const there = worktree && existsSync(worktree.path) ? worktree : undefined;
  return {
    ref: piece.ref,
    state: pieceState(piece, merged),
    ...(tip ? { branch: piece.branch } : {}),
    ...(there ? { path: there.path } : {}),
    ...(tip ? { tip } : {}),
    ...(there?.gitDir
      ? { uncommitted: uncommitted(repo, there.path, there.gitDir).length > 0 }
      : {}),
  };
}

/** Each piece of work of a ticket that has a worktree, a temporary branch or a commit. */
export function listPieces(repo: Repo, key: string): PieceListing[] {
  const entries = listWorktrees(repo.root);
  const merged = mergedPieces(repo, key);
  const branches = git(repo.root, [
    'for-each-ref',
    '--format=%(refname:lstrip=2)',
    `refs/heads/${pieceBranchName({ key, ref: '*' })}`,
  ]).split('\n');
  const named = [...branches, ...entries.map((w) => w.branch ?? w.path.split(/[\\/]/).pop()!)];
  const refs = new Set([
    ...merged.keys(),
    ...named.flatMap((name) => {
      const work = pieceOfWorkNamed(name);
      return work?.key === key ? [work.ref] : [];
    }),
  ]);
  const order = (ref: string) => ['ST', 'FIX', 'WHOLE'].indexOf(ref.split('-')[0]);
  return [...refs]
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b, undefined, { numeric: true }))
    .map((ref) => listingOf(repo, readPiece(repo, { key, ref }, entries), merged.has(ref)));
}

/** Refuse a piece of work that the ticket, as it stands, cannot start. */
function assertCanStart(t: TicketView, ref: string, merged: Map<string, MergedPiece>): void {
  const open = t.subTasks.filter((s) => !isSettled(s.status));
  const sentBack = t.status === 'To review' && (open.length > 0 || ref.startsWith('FIX-'));
  if (t.status !== 'In progress' && !sentBack) {
    throw new Refused(`${t.key} is ${t.status}: a sub task worktree needs a started ticket`);
  }
  if (ref === 'WHOLE') {
    if (t.subTasks.length) throw new Refused(`${t.key} has sub tasks: name one of them`);
    return;
  }
  if (ref.startsWith('FIX-')) {
    if (open.length) {
      const named = open.map((s) => `${s.id} (${String(s.status)})`).join(', ');
      throw new Refused(`${t.key} still has open sub tasks: ${named}`);
    }
    const fixes = [...merged.keys()].flatMap((r) => (r.startsWith('FIX-') ? [+r.slice(4)] : []));
    const next = `FIX-${String(Math.max(0, ...fixes) + 1).padStart(2, '0')}`;
    if (ref !== next) throw new Refused(`the next fix of ${t.key} is ${next}, not ${ref}`);
    return;
  }
  const subTask = t.subTasks.find((s) => s.id === ref);
  if (!subTask) throw unknownRef(t.key, ref);
  if (isSettled(subTask.status)) {
    const state = typeof subTask.status === 'string' ? subTask.status : 'promoted';
    throw new Refused(`${ref} is ${state}: there is nothing left to build`);
  }
  const missing = unsettledDependencies(subTask, t.subTasks);
  if (missing.length) {
    throw new Refused(
      `${ref} cannot start: it depends on ` +
        missing.map((d) => `${d.id} (${String(d.status)})`).join(', ') +
        ', and each must be done first',
    );
  }
}

export interface MutateOptions {
  dryRun: boolean;
}

/** Preview a git step, or run it. */
function step(opts: MutateOptions, dir: string, args: string[]): void {
  if (opts.dryRun) process.stderr.write(`[dry-run] git ${args.join(' ')}\n`);
  else git(dir, args);
}

/**
 * Cut, or reuse, the temporary branch and the worktree of a piece of work, then prepare
 * it unless that already finished.
 */
export function addPiece(
  repo: Repo,
  cfg: BoardConfig,
  t: TicketView,
  given: string,
  opts: MutateOptions & { run?: CommandRunner },
): Omit<PieceListing, 'state'> & { state?: PieceState } {
  const ref = pieceRef(t.key, given);
  engineersOf(cfg);
  assertTicketCheckout(repo, t.key);
  const merged = mergedPieces(repo, t.key);
  const on = merged.get(ref);
  const slice = sliceBranchName(t.key);
  if (on) throw new Refused(`${ref} is already on ${slice} (${short(on.commit)})`);
  assertCanStart(t, ref, merged);

  const piece = readPiece(repo, { key: t.key, ref });
  const { worktree, branch, path } = piece;
  const there = worktree !== undefined && existsSync(worktree.path);
  if (there) {
    if (worktree.branch !== branch) {
      throw new Refused(`${path} is not on ${branch}: switch it back, with its work, first`);
    }
    if (!worktree.gitDir || !existsSync(join(path, '.git'))) throw notItsWorktree(path, ref);
    if (!opts.dryRun) finishCheckout(worktree, worktree.gitDir);
  } else {
    if (somethingAt(path)) throw notItsWorktree(path, ref);
    // The record of a folder that is gone would stop git from cutting it again.
    if (worktree) step(opts, repo.root, ['worktree', 'remove', path]);
    step(
      opts,
      repo.root,
      piece.tip
        ? ['worktree', 'add', path, branch]
        : ['worktree', 'add', '--no-track', '-b', branch, path, `refs/heads/${slice}`],
    );
  }
  prepareWorktree(
    {
      label: ref,
      root: join(path, repo.prefix),
      mainRoot: repo.mainRoot,
      gitDir: worktreeGitDir(repo.commonDir, path),
      settings: repo.settings,
      dryRun: opts.dryRun,
    },
    opts.run,
  );
  const now = readPiece(repo, { key: t.key, ref });
  return opts.dryRun ? { ref, branch, path } : listingOf(repo, now, false);
}

const notItsWorktree = (path: string, ref: string) =>
  new Refused(`${path} exists and is not the worktree of ${ref}: move it away`);

/**
 * Bring back the files of a worktree whose cutting or removal was interrupted. Only files
 * that are missing are written; whatever is there stays.
 */
function finishCheckout(worktree: LinkedWorktree, gitDir: string): void {
  const removing = join(gitDir, REMOVING_MARK);
  const halfCut = worktree.locked && !isPrepared(gitDir);
  if (!halfCut && !existsSync(removing)) return;
  if (worktree.locked) git(worktree.path, ['worktree', 'unlock', worktree.path]);
  git(worktree.path, ['reset', '--quiet']);
  git(worktree.path, ['checkout-index', '--all', '--quiet']);
  rmSync(removing, { force: true });
}

/** What keeps a piece of work from being removed without losing something, if anything. */
function unmergedWork(repo: Repo, piece: Piece, merged?: MergedPiece): boolean {
  const { worktree, tip } = piece;
  if (worktree && existsSync(worktree.path)) {
    if (worktree.branch !== piece.branch || !worktree.gitDir) return true;
    const removing = existsSync(join(worktree.gitDir, REMOVING_MARK));
    const left = uncommitted(repo, worktree.path, worktree.gitDir);
    // A removal that stopped halfway leaves files missing, which is no work.
    if (left.some((e) => !removing || e.code.replace('D', '').trim())) return true;
  }
  if (!tip || tip === merged?.sha) return false;
  const ahead = git(repo.root, [
    'rev-list',
    '--count',
    tip,
    `^refs/heads/${sliceBranchName(piece.key)}`,
  ]);
  return Number(ahead) > 0;
}

/** What is left of a piece of work, as `remove` and `merge` name it. */
function leftoversOf(piece: Piece): string[] {
  return [...(piece.worktree ? [piece.path] : []), ...(piece.tip ? [piece.branch] : [])];
}

/** A worktree or a branch that could not be removed, and why. */
class NotRemoved extends Error {
  constructor(
    readonly left: string,
    readonly reason: string,
  ) {
    super(`${left} could not be removed: ${reason}`);
  }
}

/**
 * Remove the worktree, then the temporary branch. Without `discard`, git checks again that
 * the worktree is clean, and the branch goes only if it still is where it was read.
 */
function removePiece(repo: Repo, piece: Piece, discard: boolean): string[] {
  const { worktree, path, tip, branch } = piece;
  if (worktree) {
    try {
      removeWorktree(repo, worktree, discard);
    } catch (e) {
      throw new NotRemoved(path, messageOf(e));
    }
  }
  if (tip) {
    try {
      git(repo.root, ['update-ref', '-d', `refs/heads/${branch}`, tip]);
    } catch (e) {
      throw new NotRemoved(branch, messageOf(e));
    }
  }
  return leftoversOf(piece);
}

function removeWorktree(repo: Repo, worktree: LinkedWorktree, discard: boolean): void {
  const { path, gitDir } = worktree;
  const mark = gitDir && existsSync(path) ? join(gitDir, REMOVING_MARK) : undefined;
  // In a worktree already half removed, only missing files were found.
  const resumed = mark !== undefined && existsSync(mark);
  const force = discard || resumed;
  if (gitDir && mark) {
    writeFileSync(mark, '');
    rmSync(preparedMark(gitDir), { force: true });
    if (!existsSync(join(path, '.git'))) rmSync(path, { recursive: true, force: true });
    else if (!force) dropLinks(repo, path);
  }
  const gone = tryGit(repo.root, ['worktree', 'remove', ...(force ? ['--force'] : []), path]);
  if (gone.code === 0) return;
  // Git refused before it removed anything, so the worktree is not half removed.
  if (mark && !resumed && gone.code === 128) rmSync(mark, { force: true });
  throw new Error(reasonOf(gone));
}

/** Take out the links git would see as untracked files. What they point to stays. */
function dropLinks(repo: Repo, top: string): void {
  for (const { code, path } of allUncommitted(top)) {
    if (!isLinkHere(repo, top, path)) continue;
    if (code !== '??') git(top, ['--literal-pathspecs', 'rm', '--quiet', '--cached', '--', path]);
    unlinkSync(join(top, path));
  }
}

/** Remove the worktree and the temporary branch of a piece of work; returns what went. */
export function removeWork(
  repo: Repo,
  t: TicketView,
  given: string,
  opts: MutateOptions & { discard: boolean },
): { ref: string; removed: string[] } {
  const ref = pieceRef(t.key, given);
  assertTicketCheckout(repo, t.key);
  const piece = readPiece(repo, { key: t.key, ref });
  const merged = mergedPieces(repo, t.key).get(ref);
  const left = leftoversOf(piece);
  if (!left.length) {
    const known = merged || !ref.startsWith('ST-') || t.subTasks.some((s) => s.id === ref);
    if (!known) throw unknownRef(t.key, ref);
    return { ref, removed: [] };
  }
  if (!opts.discard && unmergedWork(repo, piece, merged)) {
    throw new Refused(
      `${ref} has work that is not on ${sliceBranchName(t.key)}: ` +
        'merge it, or pass --discard to lose it',
    );
  }
  if (opts.dryRun) return { ref, removed: left };
  try {
    return { ref, removed: removePiece(repo, piece, opts.discard) };
  } catch (e) {
    if (e instanceof NotRemoved) throw new Refused(e.message);
    throw e;
  }
}

/** An entry of the index as `<mode>,<blob>`, or null when the path is not in it. */
type IndexEntry = string | null;

interface MergeJournal {
  /** The ticket branch before the merge. */
  head: string;
  /** What the merge makes of it. */
  tree: string;
  /** The ticket file, relative to the top, and how it was staged, when it was. */
  ticket: string;
  staged?: { entry: IndexEntry };
}

const journalPath = (repo: Repo) => join(repo.gitDir, MERGE_JOURNAL);

function indexEntry(repo: Repo, path: string): IndexEntry {
  const args = ['--literal-pathspecs', 'ls-files', '--stage', '-z', '--', path];
  const m = /^(\d+) ([0-9a-f]+) 0\t/.exec(git(repo.top, args));
  return m ? `${m[1]},${m[2]}` : null;
}

function treeEntry(repo: Repo, tree: string, path: string): IndexEntry {
  const args = ['--literal-pathspecs', 'ls-tree', '-z', tree, '--', path];
  const m = /^(\d+) blob ([0-9a-f]+)\t/.exec(git(repo.top, args));
  return m ? `${m[1]},${m[2]}` : null;
}

/** Stage `path` as `entry` says, without touching the file. */
function setIndexEntry(repo: Repo, path: string, entry: IndexEntry): void {
  const args = entry
    ? ['--add', '--cacheinfo', `${entry},${path}`]
    : ['--force-remove', '--', path];
  git(repo.top, ['update-index', ...args]);
}

/** Close a merge: stage the ticket file as it was, and forget the journal. */
function closeMerge(repo: Repo, journal: MergeJournal): void {
  const { ticket, staged } = journal;
  if (staged && indexEntry(repo, ticket) === treeEntry(repo, 'HEAD', ticket)) {
    setIndexEntry(repo, ticket, staged.entry);
  }
  rmSync(journalPath(repo), { force: true });
}

const headOf = (repo: Repo) => git(repo.top, ['rev-parse', 'HEAD']).trim();

/**
 * Put the index and every file the merge wrote back to what HEAD holds. With `careful`, or
 * when HEAD is no longer where the merge started, a file that holds what neither side has
 * stays as it is, uncommitted. What the merge did not write always stays.
 */
function undoMerge(repo: Repo, { head: start, tree }: MergeJournal, careful: boolean): void {
  const head = headOf(repo);
  if (head === start) git(repo.top, ['read-tree', '-m', tree]);
  const inTree = filesOf(repo, tree);
  const inHead = filesOf(repo, head);
  const at = (path: string) => join(repo.top, path);
  const differs = (from: string) =>
    new Set(list0(git(repo.top, ['diff', '--name-only', '--no-renames', '-z', from])));
  const [fromTree, fromHead] = [differs(tree), differs(head)];
  const kept = (path: string): boolean => {
    const parent = parentInTheWay(repo, path);
    // A parent the merge itself wrote goes away first.
    if (parent) return inHead.has(parent) || !inTree.has(parent) || kept(parent);
    if (!somethingAt(at(path)) || isFolder(at(path))) return false;
    if (!inTree.has(path)) return true;
    return (
      (careful || head !== start) && fromTree.has(path) && (fromHead.has(path) || !inHead.has(path))
    );
  };
  const all = changesBetween(repo, start, tree).map((c) => c.path);
  const back = all.filter((path) => !kept(path));

  for (const path of back.filter((each) => !inHead.has(each))) {
    if (somethingAt(at(path)) && !isFolder(at(path))) unlinkSync(at(path));
    removeEmptyFolders(repo, isFolder(at(path)) ? path : dirname(path));
  }
  const gone = all.map((path) => `0 ${'0'.repeat(head.length)}\t${path}`);
  const entries = all.flatMap((path) => inHead.get(path) ?? []);
  git(repo.top, ['update-index', '-z', '--index-info'], [...gone, ...entries, ''].join('\0'));
  // A folder still there holds something else, so the file that was in its place waits.
  const write = back.filter(
    (path) => inHead.has(path) && !parentInTheWay(repo, path) && !isFolder(at(path)),
  );
  git(repo.top, ['checkout-index', '-f', '-u', '-z', '--stdin'], write.join('\0'));
}

/** The entries of a tree by path, each as git lists it and reads it back. */
function filesOf(repo: Repo, tree: string): Map<string, string> {
  const entries = list0(git(repo.top, ['ls-tree', '-r', '-z', '--full-tree', tree]));
  return new Map(entries.map((entry) => [entry.slice(entry.indexOf('\t') + 1), entry]));
}

/** Remove `folder` and the ones above it, up to the first that holds something. */
function removeEmptyFolders(repo: Repo, folder: string): void {
  for (let at = folder; at !== '.'; at = dirname(at)) {
    try {
      rmdirSync(join(repo.top, at));
    } catch {
      return;
    }
  }
}

/** Undo what a merge that was interrupted before its commit left in this checkout. */
function recoverMerge(repo: Repo, dryRun: boolean): void {
  const path = journalPath(repo);
  if (!existsSync(path)) return;
  let journal: MergeJournal;
  try {
    journal = JSON.parse(readFileSync(path, 'utf-8')) as MergeJournal;
  } catch {
    throw new Refused(`${path} cannot be read: see what the last merge left, then delete it`);
  }
  if (dryRun) {
    throw new Refused('the last merge was interrupted: run this with --yes to undo it and merge');
  }
  undoMerge(repo, journal, true);
  closeMerge(repo, journal);
}

/** The uncommitted paths of the ticket checkout that stop a merge. */
function strayChanges(repo: Repo, ticket: string): string[] {
  const inMain = samePath(repo.top, repo.mainTop);
  const worktrees = `${fromTop(repo, repo.worktreesDir).replace(/\/+$/, '')}/`;
  return uncommitted(repo, repo.top)
    .filter((e) => e.path !== ticket)
    .filter((e) => !(inMain && e.code === '??' && e.path.startsWith(worktrees)))
    .map((e) => e.path);
}

export interface MergeResult {
  ref: string;
  /** The squash commit on the ticket branch; absent in a dry run. */
  commit?: string;
  /** The commit of the temporary branch that is merged. */
  merged: string;
  /** Whether it was on the ticket branch before this run. */
  already: boolean;
  /** The worktree and the temporary branch that went, or would go in a dry run. */
  removed: string[];
  /** Why something is still there, once the work is on the ticket branch. */
  warning?: string;
}

/**
 * Put a piece of work on the ticket branch as one commit, then remove what it leaves. One
 * merge runs at a time in a checkout; the lock is taken before anything is read.
 */
export function mergePiece(
  repo: Repo,
  t: TicketView,
  given: string,
  commit: string,
  opts: MutateOptions,
): MergeResult {
  const ref = pieceRef(t.key, given);
  assertTicketCheckout(repo, t.key);
  const merge = () => mergeAlone(repo, t, ref, commit, opts);
  const ran = withFileLock(join(repo.gitDir, MERGE_LOCK), merge, { peek: opts.dryRun });
  if (!ran) throw new Refused('another merge runs in this checkout: wait for it to end');
  return ran.result;
}

function mergeAlone(
  repo: Repo,
  t: TicketView,
  ref: string,
  commit: string,
  opts: MutateOptions,
): MergeResult {
  const slice = sliceBranchName(t.key);
  const merged = mergedPieces(repo, t.key).get(ref);
  const subTask = t.subTasks.find((s) => s.id === ref);
  if (!merged && ref.startsWith('ST-') && !subTask) throw unknownRef(t.key, ref);
  recoverMerge(repo, opts.dryRun);
  const piece = readPiece(repo, { key: t.key, ref });
  const approved = commit.trim().toLowerCase();
  const isApproved = (sha: string) => /^[0-9a-f]{7,64}$/.test(approved) && sha.startsWith(approved);

  if (merged) {
    if (!isApproved(merged.sha)) {
      throw new Refused(
        `${ref} is already on ${slice} (${short(merged.commit)}) as ${short(merged.sha)}, ` +
          `not ${commit}`,
      );
    }
    if (unmergedWork(repo, piece, merged)) {
      throw new Refused(
        `${ref} is on ${slice} (${short(merged.commit)}), but it has later work that is not: ` +
          'kodi tickets worktree remove with --discard loses it',
      );
    }
    const done = { ref, commit: merged.commit, merged: merged.sha, already: true };
    return { ...done, ...cleanUp(repo, piece, slice, opts.dryRun) };
  }

  const { tip, worktree, path } = piece;
  if (!tip) throw new Refused(`${ref} has nothing to merge`);
  if (worktree && existsSync(worktree.path)) {
    if (worktree.branch !== piece.branch || !worktree.gitDir) {
      throw new Refused(`${path} is not on ${piece.branch}: switch it back, with its work, first`);
    }
    if (uncommitted(repo, path, worktree.gitDir).length) {
      throw new Refused(
        `${ref} has uncommitted changes in ${path}: commit them and have them checked`,
      );
    }
  }
  if (!isApproved(tip)) {
    throw new Refused(
      `${ref} moved after it was approved: ${commit} was approved, ${short(tip)} is the tip`,
    );
  }
  const ticket = fromTop(repo, relative(repo.root, t.path));
  const stray = strayChanges(repo, ticket);
  if (stray.length) throw new Refused(`${slice} has uncommitted changes: ${stray.join(', ')}`);

  const head = headOf(repo);
  const tree = mergedTree(repo, { ref, slice, head, tip, ticket });
  if (opts.dryRun) return { ref, merged: tip, already: false, removed: leftoversOf(piece) };

  const text = subTask?.subTask ?? (ref === 'WHOLE' ? t.name : 'fix what the final review found');
  const message = [
    `${t.key} ${ref}: ${text.replace(/\s+/g, ' ').trim()}`,
    `${TRAILER}: ${t.key}/${ref} ${tip}`,
  ];
  const made = commitMerge(repo, t.key, ref, { head, tree, ticket, message });
  return {
    ref,
    commit: made,
    merged: tip,
    already: false,
    ...cleanUp(repo, piece, slice, false),
  };
}

/** Remove what a merged piece of work leaves; a failure is told, and undoes nothing. */
function cleanUp(
  repo: Repo,
  piece: Piece,
  slice: string,
  dryRun: boolean,
): Pick<MergeResult, 'removed' | 'warning'> {
  if (dryRun) return { removed: leftoversOf(piece) };
  try {
    return { removed: removePiece(repo, piece, false) };
  } catch (e) {
    return { removed: [], warning: `${piece.ref} is on ${slice}, but ${messageOf(e)}` };
  }
}

/** The first folder above `path` that is a file or a link here, when there is one. */
function parentInTheWay(repo: Repo, path: string): string | undefined {
  const parts = path.split('/').slice(0, -1);
  return parts
    .map((_, i) => parts.slice(0, i + 1).join('/'))
    .find((parent) => somethingAt(join(repo.top, parent)) && !isFolder(join(repo.top, parent)));
}

/**
 * A path of this checkout that git does not hold, an ignored file for example, and that
 * bringing in `changes` would write over.
 */
function coveredBy(repo: Repo, changes: Change[]): string | undefined {
  const written = changes.filter((c) => c.newMode !== ABSENT_MODE);
  const repository = changes.find(
    ({ path, oldMode, newMode }) =>
      oldMode === GITLINK_MODE &&
      newMode !== GITLINK_MODE &&
      isFolder(join(repo.top, path)) &&
      readdirSync(join(repo.top, path)).length > 0 &&
      written.some((c) => c.path === path || c.path.startsWith(`${path}/`)),
  );
  if (repository) return repository.path;
  const others = ['--literal-pathspecs', 'ls-files', '--others', '-z', '--'];
  for (const { path, oldMode } of written) {
    const parent = parentInTheWay(repo, path);
    if (parent) {
      if (!indexEntry(repo, parent)) return parent;
    } else if (
      oldMode === ABSENT_MODE &&
      somethingAt(join(repo.top, path)) &&
      git(repo.top, [...others, path])
    ) {
      return path;
    }
  }
  return undefined;
}

/** The tree of the ticket branch with the piece of work in it, tried apart from any checkout. */
function mergedTree(
  repo: Repo,
  m: { ref: string; slice: string; head: string; tip: string; ticket: string },
): string {
  const base = tryGit(repo.top, ['merge-base', m.head, m.tip]).stdout.trim();
  if (!base) throw new Refused(`${m.ref} shares no history with ${m.slice}`);
  const changes = changesBetween(repo, base, m.tip);
  if (!changes.length) throw new Refused(`${m.ref} has nothing to merge`);
  if (changes.some((c) => c.path === m.ticket)) {
    throw new Refused(`${m.ref} changes the ticket file: only the session writes it`);
  }
  const linked = linkedPathIn(repo, changes, base);
  if (linked) {
    throw new Refused(`${m.ref} commits ${linked}, which is linked into the worktree: take it out`);
  }
  const args = ['merge-tree', '--write-tree', '--name-only', '--no-messages', '-z'];
  const tried = tryGit(repo.top, [...args, m.head, m.tip]);
  if (tried.code === 129) throw new Refused('merging a sub task needs git 2.38 or later');
  const [tree, ...files] = list0(tried.stdout);
  if (tried.code === 1) {
    throw new Refused(`${m.ref} conflicts with ${m.slice}:\n${[...new Set(files)].join('\n')}`);
  }
  if (tried.code !== 0) throw new Refused(`${m.ref} was not merged: ${reasonOf(tried)}`);
  const entering = changesBetween(repo, m.head, tree);
  if (!entering.length) throw new Refused(`${m.ref} has nothing to merge`);
  const lost = coveredBy(repo, entering);
  if (lost) {
    throw new Refused(`${m.ref} was not merged: ${lost} is here and not in git; move it away`);
  }
  return tree;
}

/**
 * Bring `tree` into the checkout and commit it, with the project's own commit hooks. When
 * the commit fails, the checkout goes back to what it was, its ticket file included.
 */
function commitMerge(
  repo: Repo,
  key: string,
  ref: string,
  m: { head: string; tree: string; ticket: string; message: string[] },
): string {
  const { head, tree, ticket } = m;
  const file = join(repo.top, ticket);
  const content = existsSync(file) ? readFileSync(file) : undefined;
  const entry = indexEntry(repo, ticket);
  const committed = treeEntry(repo, head, ticket);
  const journal: MergeJournal = {
    head,
    tree,
    ticket,
    ...(entry === committed ? {} : { staged: { entry } }),
  };
  writeFileAtomic(journalPath(repo), JSON.stringify(journal), { create: true });
  let written = false;
  let made: string | undefined;
  try {
    if (journal.staged) setIndexEntry(repo, ticket, committed);
    tryGit(repo.top, ['update-index', '-q', '--refresh']);
    git(repo.top, ['read-tree', '-m', '-u', head, tree]);
    written = true;
    made = commitStaged(repo, m.message);
    assertWhatEntered(repo, key, ref, made, ticket);
    closeMerge(repo, journal);
    return made;
  } catch (e) {
    let reason = messageOf(e);
    try {
      // Git moves HEAD back only from the commit made here, so nobody else's is undone.
      if (made && tryGit(repo.top, ['update-ref', 'HEAD', `${made}^`, made]).code !== 0) {
        reason += `\ncommit ${short(made)} stays on ${sliceBranchName(key)}, which moved after it`;
      }
      undoMerge(repo, journal, !written);
      if (content && !(existsSync(file) && readFileSync(file).equals(content))) {
        writeFileAtomic(file, content);
      }
      closeMerge(repo, journal);
    } catch (undo) {
      throw new Refused(
        `${ref} was not merged: ${reason}\n` +
          `and the checkout could not be put back: ${messageOf(undo)}`,
      );
    }
    const left = strayChanges(repo, ticket);
    throw new Refused(
      `${ref} was not merged: ${reason}` +
        (left.length ? `\nleft as they are, changed while it ran: ${left.join(', ')}` : ''),
    );
  }
}

/** Commit what is staged; returns the commit, as git itself names it. */
function commitStaged(repo: Repo, message: string[]): string {
  const printed = git(repo.top, [
    ...['-c', 'core.abbrev=no', 'commit', '--no-status'],
    ...message.flatMap((text) => ['-m', text]),
  ]);
  // HEAD may already hold a later commit of someone else. Hooks print on stderr.
  const made = /^\[[^\]]*\b([0-9a-f]{40,64})\]/m.exec(printed)?.[1];
  if (!made) throw new Error(`git did not name its commit: ${printed.trim()}`);
  return made;
}

/** Refuse a commit whose hooks dropped its trailer, or put in what must stay out. */
function assertWhatEntered(
  repo: Repo,
  key: string,
  ref: string,
  made: string,
  ticket: string,
): void {
  const message = git(repo.top, ['log', '-1', '--no-show-signature', '--format=%B', made]);
  if (!trailersIn(message, key).some(([r]) => r === ref)) {
    throw new Error(`a commit hook took out the line "${TRAILER}: ${key}/${ref}"`);
  }
  const changes = changesBetween(repo, `${made}^`, made);
  const intruder = changes.some((c) => c.path === ticket)
    ? ticket
    : linkedPathIn(repo, changes, `${made}^`);
  if (intruder) throw new Error(`a commit hook put ${intruder} in the commit`);
}
