import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { execRead } from './exec.js';
import { inForce, type SpecArtifact, type SpecIndex } from './spec/artifacts.js';
import { formatCreated } from './spec/dates.js';
import { writeFileAtomic } from './spec/files.js';
import { isWaiting, reachOf } from './spec/links.js';
import { hldRoot, parseId, resolveId, type SpecKind } from './spec/store.js';
import { DeprecatedReason } from './templates/artifact.js';

/**
 * The approval question: a single-choice AskUserQuestion whose text opens with
 * `[kodi-approval] <action> <ID>`. The guard before the question and the hook after
 * it recognise it the same way, through {@link readApprovalQuestion}.
 */
export const APPROVAL_MARKER = '[kodi-approval]';

export const APPROVAL_ACTIONS = ['approve', 'reopen', 'deprecate', 'done'] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

/** The kinds of ID each action takes. */
const ACTION_KINDS: Record<ApprovalAction, SpecKind[]> = {
  approve: ['hld', 'prd', 'fdd', 'adr'],
  reopen: ['hld'],
  deprecate: ['prd', 'fdd', 'adr'],
  done: ['ticket'],
};

/** The one label that approves: `Reopen` on a reopen question, `Approve` on every other. */
export function approvingLabel(action: ApprovalAction): string {
  return action === 'reopen' ? 'Reopen' : 'Approve';
}

/** One question of an AskUserQuestion call, as the tool input carries it. */
export interface AskQuestion {
  question?: unknown;
  header?: unknown;
  options?: unknown;
  multiSelect?: unknown;
}

/** What a human-only step reaches besides the document it names, as IDs in order of number. */
export interface StepReach {
  /** What the approval replaces. */
  replaces: string[];
  /** What the approval corrects; more than one is a conflict no approval accepts. */
  corrects: string[];
  /** The corrections that leave force with what is replaced or deprecated. */
  corrections: string[];
}

/** What a question shows of its step: what it reaches and, to deprecate, the reason. */
export interface Shown extends StepReach {
  reason?: string;
}

export type ApprovalQuestion =
  | { ok: true; id: string; action: ApprovalAction; label: string; shown: Shown }
  | { ok: false; id: string; problem: string };

/** The line of a question that lists each part of what its step reaches. */
const REACH_LABELS = {
  replaces: 'Replaces',
  corrects: 'Corrects',
  corrections: 'Corrections taken along',
} as const;
const REACH_PARTS = ['replaces', 'corrects', 'corrections'] as const;
type ReachPart = (typeof REACH_PARTS)[number];

const NOT_NEEDED: Record<ReachPart, string> = {
  replaces: 'it replaces nothing: remove the line',
  corrects: 'it corrects nothing: remove the line',
  corrections: 'no correction is taken along: remove the line',
};
const REASON_NEEDED = 'deprecate needs one line "Reason: <why>", at most 300 characters';

/** The parts of its reach a question may show, by its action and the kind of its ID. */
function partsOf(action: ApprovalAction, kind: SpecKind): readonly ReachPart[] {
  if (kind === 'hld' || kind === 'ticket') return [];
  return action === 'approve' ? REACH_PARTS : ['corrections'];
}

function firstLine(text: string): string {
  return text.replace(/\r\n/g, '\n').trimStart().split('\n')[0].trim();
}

/** Whether a question is an approval question: its first line opens with the marker. */
export function isApprovalQuestion(q: unknown): boolean {
  const text = (q as AskQuestion | null)?.question;
  return typeof text === 'string' && firstLine(text).startsWith(APPROVAL_MARKER);
}

/** The IDs of a list, each of `kind` and once, in order of number; undefined when it is not one. */
function idList(text: string, kind: SpecKind): string[] | undefined {
  const ids = text.split(', ');
  const ordered = ids.every((id, i) => {
    const parsed = parseId(id);
    return parsed?.id === id && parsed.kind === kind && (i === 0 || ids[i - 1] < id);
  });
  return ordered ? ids : undefined;
}

/** Read the lines that say what a question's step reaches and why, or what is wrong with one. */
function readShown(text: string, action: ApprovalAction, kind: SpecKind): Shown | string {
  const shown: Shown = { replaces: [], corrects: [], corrections: [] };
  const lines = text.replace(/\r\n?/g, '\n').trim().split('\n').slice(1);
  const order = ['replaces', 'corrects', 'reason', 'corrections taken along'];
  const label = (line: string) => order.indexOf(line.split(':')[0].trim().toLowerCase());
  const found = lines
    .map((line, at) => ({ line, at, rank: label(line) }))
    .filter((l) => l.rank >= 0);

  const reasons = found.filter((l) => order[l.rank] === 'reason');
  if (action !== 'deprecate') {
    if (reasons.length) return 'only a deprecate question has a Reason line';
  } else {
    const [line] = reasons;
    const reason = DeprecatedReason.safeParse(/^Reason:(.*)$/.exec(line?.line ?? '')?.[1]);
    // Anything else below the reason would read as more of it.
    const more = lines.slice((line?.at ?? 0) + 1).some((l) => l.trim() && label(l) < 0);
    if (reasons.length !== 1 || !reason.success || more) return REASON_NEEDED;
    shown.reason = reason.data;
  }
  for (const part of REACH_PARTS) {
    const name = REACH_LABELS[part];
    const own = found.filter((l) => order[l.rank] === name.toLowerCase());
    if (!own.length) continue;
    if (!partsOf(action, kind).includes(part)) return NOT_NEEDED[part];
    const ids = own[0].line.startsWith(`${name}: `)
      ? idList(own[0].line.slice(name.length + 2).trimEnd(), kind)
      : undefined;
    if (own.length > 1 || !ids || (part === 'corrects' && ids.length > 1)) {
      const what = part === 'corrects' ? 'one ID' : 'IDs in order of number, separated by ", "';
      return `the line "${name}:" must be there once and hold ${what}`;
    }
    shown[part] = ids;
  }
  if (found.some((l, i) => i > 0 && l.rank < found[i - 1].rank)) {
    return 'its last lines go in this order: Replaces, Corrects, Reason, Corrections taken along';
  }
  return shown;
}

/** What an approval or a deprecation of `a` reaches now; nothing for any other step. */
export function stepReach(index: SpecIndex, a: SpecArtifact, action: ApprovalAction): StepReach {
  const applies = (action === 'approve' && isWaiting(a)) || (action === 'deprecate' && inForce(a));
  if (!applies) return { replaces: [], corrects: [], corrections: [] };
  const { replaces, corrects, takesAlong } = reachOf(index, a);
  const ids = (docs: SpecArtifact[]) => docs.map((d) => d.id);
  return { replaces: ids(replaces), corrects: ids(corrects), corrections: ids(takesAlong) };
}

const sameIds = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();

/** What is wrong with the lines of a question whose step reaches `now`; undefined when nothing is. */
export function reachProblem(shown: StepReach, now: StepReach): string | undefined {
  if (now.corrects.length > 1) {
    return `it would correct both ${now.corrects.join(' and ')}; a correction has one target`;
  }
  for (const part of REACH_PARTS) {
    if (sameIds(shown[part], now[part])) continue;
    return now[part].length
      ? `it must have the line "${REACH_LABELS[part]}: ${now[part].join(', ')}"`
      : NOT_NEEDED[part];
  }
  return undefined;
}

/**
 * Read an approval question: its action, its ID, its approving label and what it shows
 * of its step, or what is wrong with it. Call it only on a question
 * {@link isApprovalQuestion} recognised.
 */
export function readApprovalQuestion(q: AskQuestion): ApprovalQuestion {
  const words = firstLine(String(q.question)).slice(APPROVAL_MARKER.length).trim().split(/\s+/);
  const [actionWord = '', ref = ''] = words;
  const parsed = parseId(ref);
  const id = parsed?.id ?? (ref || 'an unnamed ID');
  const bad = (problem: string): ApprovalQuestion => ({ ok: false, id, problem });

  if (!(APPROVAL_ACTIONS as readonly string[]).includes(actionWord)) {
    return bad(`unknown action "${actionWord}" (expected ${APPROVAL_ACTIONS.join(', ')})`);
  }
  const action = actionWord as ApprovalAction;
  const kinds = ACTION_KINDS[action];
  if (!parsed || !kinds.includes(parsed.kind)) {
    return bad(`"${ref}" is not a ${kinds.map(kindName).join(', ')} ID, as ${action} needs`);
  }
  if (typeof q.header !== 'string' || !q.header.toUpperCase().includes(parsed.id)) {
    return bad(`the header does not hold ${parsed.id}`);
  }
  if (q.multiSelect !== undefined && q.multiSelect !== false) return bad('multi-select is on');
  const label = approvingLabel(action);
  const labels = Array.isArray(q.options)
    ? q.options.map((o) => (o as { label?: unknown } | null)?.label)
    : [];
  const approving = labels.filter((l) => l === label).length;
  if (approving !== 1) {
    return bad(
      approving === 0
        ? `no option is labelled "${label}"`
        : `more than one option is labelled "${label}"`,
    );
  }
  const shown = readShown(String(q.question), action, parsed.kind);
  if (typeof shown === 'string') return bad(shown);
  return { ok: true, id: parsed.id, action, label, shown };
}

function kindName(kind: SpecKind): string {
  return kind === 'ticket' ? 'TASK' : kind.toUpperCase();
}

/**
 * The fingerprint of a file's content: the SHA-256 of its text with line endings
 * normalised to LF and the leading front-matter block removed, so a front-matter
 * rewrite leaves it unchanged.
 */
export function contentFingerprint(text: string): string {
  const body = text.replace(/\r\n/g, '\n').replace(/^---\n(?:[\s\S]*?\n)?---(?:\n|$)/, '');
  return createHash('sha256').update(body).digest('hex');
}

/** The folder of the approval store, inside the repository's common git dir. */
export const APPROVAL_STORE = 'kodi-approvals';

/** How long an approval token stays valid after it is written. */
export const APPROVAL_TTL_MS = 10 * 60 * 1000;

/** One approval token: `<ID>.<action>.json` in the store. */
export interface ApprovalToken {
  id: string;
  action: ApprovalAction;
  fingerprint: string;
  /** What the question said the approval replaces. */
  replaces: string[];
  /** What the question said the approval corrects; absent when it corrects nothing. */
  corrects?: string;
  /** The corrections the question said are taken along. */
  corrections: string[];
  /** Why the document is deprecated, as the human approved it: on `deprecate` only. */
  reason?: string;
  answer: string;
  created: string;
  expires: string;
  /** Kept for audit only; never checked. */
  session_id: string;
  /** Kept for audit only; never checked. */
  tool_use_id: string;
}

export interface StoreDeps {
  read?: (args: string[]) => string;
  now?: () => Date;
}

/**
 * The approval store of the repository `cwd` is in: `kodi-approvals` in the common
 * git dir, so every worktree resolves the same folder. Undefined outside a repository.
 */
export function approvalStoreDir(cwd: string, read = execRead): string | undefined {
  try {
    const common = read([
      'git',
      '-C',
      cwd,
      'rev-parse',
      '--path-format=absolute',
      '--git-common-dir',
    ]).trim();
    return common ? join(common, APPROVAL_STORE) : undefined;
  } catch {
    return undefined;
  }
}

export function tokenFileName(id: string, action: ApprovalAction): string {
  return `${id}.${action}.json`;
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

/** A token file read whole and valid, or undefined when it cannot be trusted. */
function readToken(path: string, name: string): ApprovalToken | undefined {
  let t: Partial<Record<keyof ApprovalToken, unknown>>;
  try {
    t = JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return undefined;
  }
  if (!t || typeof t !== 'object') return undefined;
  const strings = [
    t.id,
    t.action,
    t.fingerprint,
    t.answer,
    t.created,
    t.expires,
    t.session_id,
    t.tool_use_id,
  ];
  if (!strings.every((v) => typeof v === 'string' && v.length > 0)) return undefined;
  const token = t as ApprovalToken;
  if (!(APPROVAL_ACTIONS as readonly string[]).includes(token.action)) return undefined;
  if (name !== tokenFileName(token.id, token.action)) return undefined;
  if (!/^[0-9a-f]{64}$/.test(token.fingerprint)) return undefined;
  const isId = (v: unknown) => typeof v === 'string' && parseId(v)?.id === v;
  const isIdList = (v: unknown) => Array.isArray(v) && v.every(isId);
  if (!isIdList(token.replaces) || !isIdList(token.corrections)) return undefined;
  if (token.corrects !== undefined && !isId(token.corrects)) return undefined;
  const reasoned = DeprecatedReason.safeParse(token.reason).success;
  if (token.action === 'deprecate' ? !reasoned : token.reason !== undefined) return undefined;
  if (!ISO.test(token.created) || !ISO.test(token.expires)) return undefined;
  return token;
}

function isExpired(token: ApprovalToken, now: Date): boolean {
  return Date.parse(token.expires) <= now.getTime();
}

/**
 * Delete every expired or unreadable approval token in the store. Returns the names
 * of the expired ones, so a check can say its token expired rather than vanished.
 */
export function cleanStore(dir: string, now = new Date()): string[] {
  if (!existsSync(dir)) return [];
  const expired: string[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    const path = join(dir, name);
    const token = readToken(path, name);
    if (token && !isExpired(token, now)) continue;
    rmSync(path, { force: true });
    if (token) expired.push(name);
  }
  return expired;
}

/** A token for an approving answer, valid from `now` for the window. */
export function newToken(fields: {
  id: string;
  action: ApprovalAction;
  fingerprint: string;
  shown?: Shown;
  answer: string;
  session_id: string;
  tool_use_id: string;
  now?: Date;
}): ApprovalToken {
  const { now = new Date(), shown, ...rest } = fields;
  const [corrects] = shown?.corrects ?? [];
  return {
    id: rest.id,
    action: rest.action,
    fingerprint: rest.fingerprint,
    replaces: shown?.replaces ?? [],
    ...(corrects === undefined ? {} : { corrects }),
    corrections: shown?.corrections ?? [],
    ...(shown?.reason === undefined ? {} : { reason: shown.reason }),
    answer: rest.answer,
    created: now.toISOString(),
    expires: new Date(now.getTime() + APPROVAL_TTL_MS).toISOString(),
    session_id: rest.session_id,
    tool_use_id: rest.tool_use_id,
  };
}

/** Write a token, replacing any earlier one for the same ID and action. */
export function writeToken(dir: string, token: ApprovalToken): string {
  const path = join(dir, tokenFileName(token.id, token.action));
  writeFileAtomic(path, JSON.stringify(token, null, 2) + '\n');
  return path;
}

export function deleteToken(dir: string, id: string, action: ApprovalAction): void {
  rmSync(join(dir, tokenFileName(id, action)), { force: true });
}

/** The artifact or ticket file an ID names in the project `cwd` is in. */
export function approvalTarget(cwd: string, id: string): string | undefined {
  try {
    return resolveId(hldRoot(cwd), id)?.path;
  } catch {
    return undefined;
  }
}

/** The canonical ID a reference names, or undefined when it names none. */
function approvalId(ref: string): string | undefined {
  return parseId(ref)?.id;
}

export type ApprovalCheck = { ok: true; token: ApprovalToken } | { ok: false; message: string };

/** The refusal for a move with no approval token. */
export function missingApprovalMessage(id: string, action: ApprovalAction): string {
  return (
    `refused: ${id} needs the human's "${approvingLabel(action)}" on the approval question ` +
    `(${action}). Ask it, then run this command again. If it was answered, the approval ` +
    `hook recorded nothing: check it is wired (kodi upgrade).`
  );
}

/**
 * Whether a human-only move of `ref` may run: after the store is cleaned, its token
 * must exist, name the same ID and action, be unexpired, and carry the fingerprint of
 * the file as it is now. What `step` replaces, corrects and takes along now and, to
 * deprecate, its reason must be what the question showed. A difference in any of them
 * deletes the token. A passing check leaves the token in place; {@link consumeApproval}
 * deletes it once the move is written.
 */
export function checkApproval(
  cwd: string,
  ref: string,
  action: ApprovalAction,
  deps: StoreDeps = {},
  step: Shown = { replaces: [], corrects: [], corrections: [] },
): ApprovalCheck {
  const refuse = (message: string): ApprovalCheck => ({ ok: false, message });
  const id = approvalId(ref);
  if (!id) return refuse(`refused: "${ref}" is not an ID.`);
  const dir = approvalStoreDir(cwd, deps.read);
  if (!dir) return refuse(missingApprovalMessage(id, action));
  const name = tokenFileName(id, action);
  if (cleanStore(dir, deps.now?.()).includes(name)) {
    return refuse(
      `refused: the approval of ${id} (${action}) expired. Ask the approval question again.`,
    );
  }
  const token = readToken(join(dir, name), name);
  if (!token || token.id !== id || token.action !== action) {
    return refuse(missingApprovalMessage(id, action));
  }
  const file = approvalTarget(cwd, id);
  if (!file) return refuse(`refused: ${id} not found.`);
  if (contentFingerprint(readFileSync(file, 'utf-8')) !== token.fingerprint) {
    deleteToken(dir, id, action);
    return refuse(
      `refused: ${id} changed after the human approved it. Ask the approval question again.`,
    );
  }
  const shown: StepReach = { ...token, corrects: token.corrects ? [token.corrects] : [] };
  const changed = REACH_PARTS.find((part) => !sameIds(shown[part], step[part]));
  if (changed) {
    deleteToken(dir, id, action);
    const what = {
      replaces: `what ${id} replaces`,
      corrects: `what ${id} corrects`,
      corrections: `the corrections ${id} takes along`,
    }[changed];
    const list = (ids: string[]) => ids.join(', ') || 'none';
    return refuse(
      `refused: ${what} changed after the human answered (shown: ${list(shown[changed])}; ` +
        `now: ${list(step[changed])}). Ask the approval question again.`,
    );
  }
  if (action === 'deprecate' && step.reason?.trim() !== token.reason?.trim()) {
    deleteToken(dir, id, action);
    return refuse(
      `refused: the reason is not the one the human approved for ${id}. ` +
        'Ask the approval question again.',
    );
  }
  return { ok: true, token };
}

/** Delete the token of a move once the move is written: a token is single-use. */
export function consumeApproval(
  cwd: string,
  ref: string,
  action: ApprovalAction,
  deps: StoreDeps = {},
): void {
  const id = approvalId(ref);
  const dir = id && approvalStoreDir(cwd, deps.read);
  if (id && dir) deleteToken(dir, id, action);
}

/** The git identity of the repository at `cwd`; an unset key reads as empty. */
export function gitIdentity(cwd: string, read = execRead): { name: string; email: string } {
  const get = (key: string) => {
    try {
      return read(['git', '-C', cwd, 'config', key]).trim();
    } catch {
      return '';
    }
  };
  return { name: get('user.name'), email: get('user.email') };
}

/** The front-matter keys an approval writes: who approved, and when. */
export interface ApproverFields {
  approved_by: string;
  approved_at: string;
}

export type ApproverResult = { ok: true; fields: ApproverFields } | { ok: false; message: string };

/**
 * The approver of `id`: `Full Name <email>` from git, and the date in the format of
 * `created`. Refuses when git has no user.name or user.email, so the caller stops
 * before anything is written and the token stays for a retry.
 */
export function approverFields(cwd: string, id: string, deps: StoreDeps = {}): ApproverResult {
  const { name, email } = gitIdentity(cwd, deps.read);
  if (!name || !email) {
    return {
      ok: false,
      message:
        `refused: ${id} cannot record its approver: git user.name or user.email is not set. ` +
        `Run git config user.name "<name>" and git config user.email "<email>", then run ` +
        `this command again.`,
    };
  }
  return {
    ok: true,
    fields: { approved_by: `${name} <${email}>`, approved_at: formatCreated(deps.now?.()) },
  };
}
