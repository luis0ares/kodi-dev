import { createHash } from 'node:crypto';
import { parseId, type SpecKind } from './spec/store.js';

/**
 * The approval question: a single-choice AskUserQuestion whose text opens with
 * `[kodi-approval] <action> <ID>`. The guard before the question and the hook after
 * it recognise it the same way, through {@link readApprovalQuestion}.
 */
export const APPROVAL_MARKER = '[kodi-approval]';

export const APPROVAL_ACTIONS = ['approve', 'reopen', 'done'] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

/** The kinds of ID each action takes. */
const ACTION_KINDS: Record<ApprovalAction, SpecKind[]> = {
  approve: ['hld', 'prd', 'fdd', 'adr'],
  reopen: ['hld'],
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

export type ApprovalQuestion =
  | { ok: true; id: string; action: ApprovalAction; label: string }
  | { ok: false; id: string; problem: string };

function firstLine(text: string): string {
  return text.replace(/\r\n/g, '\n').trimStart().split('\n')[0].trim();
}

/** Whether a question is an approval question: its first line opens with the marker. */
export function isApprovalQuestion(q: unknown): boolean {
  const text = (q as AskQuestion | null)?.question;
  return typeof text === 'string' && firstLine(text).startsWith(APPROVAL_MARKER);
}

/**
 * Read an approval question: its action, its ID and its approving label, or what is
 * wrong with it. Call it only on a question {@link isApprovalQuestion} recognised.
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
  return { ok: true, id: parsed.id, action, label };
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
