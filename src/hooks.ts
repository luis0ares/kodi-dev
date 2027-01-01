import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  APPROVAL_STORE,
  approvalStoreDir,
  approvalTarget,
  cleanStore,
  contentFingerprint,
  deleteToken,
  isApprovalQuestion,
  newToken,
  reachProblem,
  readApprovalQuestion,
  stepReach,
  writeToken,
  type ApprovalQuestion,
  type AskQuestion,
} from './approval.js';
import { artifactPaths, loadBoardConfig } from './config.js';
import { execRead } from './exec.js';
import {
  changedFiles,
  commandSegments,
  diffBase,
  loadGateConfig,
  planChecks,
  renderResults,
  repoRoot,
  runChecks,
  runShell,
  type ShellRunner,
} from './gate.js';
import { isDocument, loadIndex, mustGet, statusOf } from './spec/artifacts.js';
import { hldRoot, parseId } from './spec/store.js';
import { DocumentStatus, isInForce } from './templates/artifact.js';

/**
 * The deterministic half of kodi's laws: each hook reads the event JSON Claude Code
 * pipes on stdin and answers with an exit code. 0 lets the action through, 2 blocks it
 * with stderr as the reason. A hook with nothing to enforce here exits 0.
 */
export interface HookInput {
  cwd?: string;
  session_id?: unknown;
  tool_use_id?: unknown;
  stop_hook_active?: boolean;
  tool_name?: string;
  tool_input?: { command?: string; file_path?: string; questions?: unknown; answers?: unknown };
  tool_response?: unknown;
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
  now?: () => Date;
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

/**
 * PreToolUse Bash: a forced push rewrites history someone may stand on. Only a
 * slice branch may take one. A command naming the approval store is refused too.
 */
export function guardPush(input: HookInput, deps: HookDeps = {}): HookResult {
  const command = input.tool_input?.command;
  if (!command) return ALLOW;
  const read = deps.read ?? execRead;
  if (command.includes(APPROVAL_STORE)) {
    return storeRefusal(approvalStoreDir(input.cwd ?? process.cwd(), read) ?? APPROVAL_STORE);
  }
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
    const bad = branches.find((b) => !b.startsWith('slice/'));
    if (bad !== undefined || !branches.length) {
      return {
        code: 2,
        stderr:
          `refused: a forced push to "${bad ?? 'an unknown branch'}". Only slice/* ` +
          `branches may be force-pushed.`,
      };
    }
  }
  return ALLOW;
}

/** The project's `hld` folder; an unreadable config reads as the default. */
function hldFolder(dir: string): string {
  try {
    return artifactPaths(loadBoardConfig(dir)).hld;
  } catch {
    return artifactPaths().hld;
  }
}

/** The status in a document's front matter; empty when it has none. */
export function statusIn(text: string): string {
  const block = /^---\n([\s\S]*?)\n---/.exec(text.replace(/\r\n/g, '\n'));
  return /^status:[ \t]*(\S+)[ \t]*$/m.exec(block?.[1] ?? '')?.[1] ?? '';
}

function storeRefusal(path: string): HookResult {
  return {
    code: 2,
    stderr:
      `refused: ${path} is kodi's approval store; only the approval hook writes it. ` +
      `Ask the approval question instead.`,
  };
}

/** A path with every symlink in its existing part resolved; the rest is kept as written. */
function realPath(path: string): string {
  const missing: string[] = [];
  let dir = resolve(path);
  while (!existsSync(dir) && dirname(dir) !== dir) {
    missing.unshift(basename(dir));
    dir = dirname(dir);
  }
  try {
    return join(realpathSync(dir), ...missing);
  } catch {
    return resolve(path);
  }
}

function isInside(dir: string, path: string): boolean {
  const rel = relative(dir, path);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

/**
 * PreToolUse Edit|Write: an ADR in force is not edited in place. An ADR is a file in
 * the `adrs/` folder of an HLD folder; its status changes only through the CLI. A file
 * inside the approval store is refused too.
 */
export function guardAdr(input: HookInput, deps: HookDeps = {}): HookResult {
  const file = input.tool_input?.file_path;
  if (!file) return ALLOW;
  const cwd = input.cwd ?? process.cwd();
  const abs = isAbsolute(file) ? file : resolve(cwd, file);
  const read = deps.read ?? execRead;
  const store = approvalStoreDir(cwd, read);
  if (store && (isInside(store, abs) || isInside(realPath(store), realPath(abs)))) {
    return storeRefusal(abs);
  }
  const root = repoRoot(cwd, read) ?? cwd;
  const rel = relative(root, abs).split(sep).join('/');
  const inAdrs = new RegExp(`^${escapeRegExp(hldFolder(root))}/[^/]+/adrs/[^/]+\\.md$`);
  if (!inAdrs.test(rel) || !existsSync(abs)) return ALLOW;
  const status = statusIn(readFileSync(abs, 'utf-8'));
  if (!isInForce(status)) return ALLOW;
  return {
    code: 2,
    stderr:
      `refused: ${rel} is an ADR in force (${status}). Changing a decision is a new ADR ` +
      `(kodi spec new adr) that replaces it (kodi spec supersede) or corrects it ` +
      `(kodi spec amend) once the human approves it.`,
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

const ASK_USER_QUESTION = 'AskUserQuestion';

/** Whether an answer map carries an answer for `question`; a map that is not one counts as filled. */
function hasAnswer(answers: unknown, question: string): boolean {
  if (answers === undefined || answers === null) return false;
  if (typeof answers !== 'object' || Array.isArray(answers)) return true;
  const value = (answers as Record<string, unknown>)[question];
  return value !== undefined && value !== null && value !== '';
}

const notInFormat = (id: string, problem: string): HookResult => ({
  code: 2,
  stderr: `refused: the approval question for ${id} is not in kodi's format: ${problem}. See the kodi-cli skill.`,
});

/**
 * Refuse a question that does not show what its step replaces, corrects and takes along,
 * as the documents say now. Documents are read only when a PRD, an FDD or an ADR is
 * approved or deprecated, and one that cannot be read refuses the question.
 */
function checkReach(
  cwd: string,
  { id, action, shown }: Extract<ApprovalQuestion, { ok: true }>,
): HookResult {
  const kind = parseId(id)?.kind;
  if ((action !== 'approve' && action !== 'deprecate') || kind === 'hld') return ALLOW;
  let problem: string | undefined;
  try {
    const index = loadIndex(hldRoot(cwd));
    const a = mustGet(index, id);
    if (!isDocument(a) || !DocumentStatus.safeParse(statusOf(a)).success) throw new Error(id);
    problem = reachProblem(shown, stepReach(index, a, action));
  } catch {
    return {
      code: 2,
      stderr:
        `kodi approval guard: ${id} could not be read, so what it replaces, corrects or takes ` +
        'along is unknown; the question is not shown.',
    };
  }
  return problem ? notInFormat(id, problem) : ALLOW;
}

/**
 * PreToolUse AskUserQuestion: an approval question is asked in kodi's format, with no
 * answer, so only the human can answer it, and showing every document its step reaches.
 * A call it cannot read is refused.
 */
export function guardApproval(input: HookInput): HookResult {
  if (input.tool_name !== undefined && input.tool_name !== ASK_USER_QUESTION) return ALLOW;
  const questions = input.tool_input?.questions;
  if (input.tool_name === undefined || !Array.isArray(questions)) {
    return {
      code: 2,
      stderr:
        'kodi approval guard: could not read the question call; it is not shown. ' +
        'The Claude Code payload may have changed; a kodi release fixes it.',
    };
  }
  for (const q of questions.filter(isApprovalQuestion) as AskQuestion[]) {
    const read = readApprovalQuestion(q);
    if (!read.ok) return notInFormat(read.id, read.problem);
    if (hasAnswer(input.tool_input?.answers, q.question as string)) {
      return {
        code: 2,
        stderr:
          `refused: the approval question for ${read.id} arrived with its answer filled in. ` +
          `Ask it with no answer; only the human answers it.`,
      };
    }
    const reach = checkReach(input.cwd ?? process.cwd(), read);
    if (reach.code !== 0) return reach;
  }
  return ALLOW;
}

const UNREADABLE_ANSWER =
  "kodi approval hook: could not read the human's answer; no approval recorded. " +
  'The Claude Code payload may have changed; a kodi release fixes it.';

function nonEmpty(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * PostToolUse AskUserQuestion: turns the human's answer to each approval question into
 * the store. The approving label writes a token for that ID and action, with what the
 * question showed, replacing any earlier one; any other answer deletes it. An answer it
 * cannot read records nothing and is reported, naming this hook.
 */
export function approvalHook(input: HookInput, deps: HookDeps = {}): HookResult {
  if (input.tool_name !== undefined && input.tool_name !== ASK_USER_QUESTION) return ALLOW;
  const response = isRecord(input.tool_response) ? input.tool_response : undefined;
  const questions = Array.isArray(response?.questions)
    ? response.questions
    : input.tool_input?.questions;
  if (input.tool_name === undefined || !Array.isArray(questions)) {
    return { code: 2, stderr: UNREADABLE_ANSWER };
  }
  const approvals = questions.filter(isApprovalQuestion) as AskQuestion[];
  if (!approvals.length) return ALLOW;

  const cwd = input.cwd ?? process.cwd();
  const dir = approvalStoreDir(cwd, deps.read);
  if (!dir) {
    return {
      code: 2,
      stderr:
        'kodi approval hook: no git repository holds the approval store; no approval recorded.',
    };
  }
  const now = deps.now?.() ?? new Date();
  const answers =
    isRecord(response?.answers) && nonEmpty(input.session_id) && nonEmpty(input.tool_use_id)
      ? response.answers
      : undefined;
  const errors = new Set<string>();
  try {
    cleanStore(dir, now);
    for (const q of approvals) {
      const read = readApprovalQuestion(q);
      if (!read.ok) {
        errors.add(
          `kodi approval hook: the approval question for ${read.id} is not in kodi's format: ` +
            `${read.problem}; no approval recorded.`,
        );
        continue;
      }
      const answer = answers?.[q.question as string];
      if (answer !== read.label) deleteToken(dir, read.id, read.action);
      if (typeof answer !== 'string') {
        errors.add(UNREADABLE_ANSWER);
        continue;
      }
      if (answer !== read.label) continue;
      const file = approvalTarget(cwd, read.id);
      if (!file) {
        errors.add(`kodi approval hook: ${read.id} not found; no approval recorded.`);
        continue;
      }
      writeToken(
        dir,
        newToken({
          id: read.id,
          action: read.action,
          fingerprint: contentFingerprint(readFileSync(file, 'utf-8')),
          shown: read.shown,
          answer,
          session_id: input.session_id as string,
          tool_use_id: input.tool_use_id as string,
          now,
        }),
      );
    }
  } catch (err) {
    errors.add(
      `kodi approval hook: could not update the approval store (${(err as Error).message}); ` +
        'no approval recorded.',
    );
  }
  return errors.size ? { code: 2, stderr: [...errors].join('\n') } : ALLOW;
}
