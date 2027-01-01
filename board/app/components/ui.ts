// Shared presentational helpers for the board UI: the color of each status and a few
// render rules. No data access, no mutation — pure mapping and validation.

import type { BoardTicket, SubTask, TicketStatus } from '@/lib/tickets/types';

// A status's color is the shell's colored dot (`kd-status`, /__kodi/shell.css). The
// arrival tint below stays a daisyUI semantic color: full class literals so Tailwind's
// JIT scanner picks them up.

/**
 * One-shot arrival tint per status. Selects the CSS custom-property
 * hook (`arrive-*`) that `.kodi-arriving` in globals.css color-mixes into the card
 * background at low intensity — the NEW column's status color. Driven purely by the
 * ticket's status via a class name, NEVER by an inline style built
 * from ticket data (security: no dynamic style from ticket content).
 */
export const STATUS_ARRIVE: Record<TicketStatus, string> = {
  Pending: 'arrive-neutral',
  'In progress': 'arrive-info',
  'To review': 'arrive-warning',
  Done: 'arrive-success',
};

/** The four ways a sub task is drawn; any unknown status word is drawn as `todo`. */
export type SubTaskTone = 'done' | 'progress' | 'promoted' | 'todo';

const PROMOTED = 'promoted to';

/** How a sub task's status is drawn. */
export function subTaskTone(status: string): SubTaskTone {
  if (status === 'done') return 'done';
  if (status === 'in progress') return 'progress';
  if (status === PROMOTED || status.startsWith(`${PROMOTED} `)) return 'promoted';
  return 'todo';
}

/** A sub task is settled when it is done or was promoted to its own ticket. */
export function isSettledSubTask(status: string): boolean {
  const tone = subTaskTone(status);
  return tone === 'done' || tone === 'promoted';
}

/** The ticket key a promoted status names, or '' when it names none. */
export function promotedTarget(status: string): string {
  return subTaskTone(status) === 'promoted' ? status.slice(PROMOTED.length).trim() : '';
}

/** The rows each sub task waits for; an ID the ticket does not have is left out. */
function dependencyRows(subTasks: SubTask[]): Map<SubTask, SubTask[]> {
  return new Map(
    subTasks.map((sub) => [sub, subTasks.filter((other) => sub.dependsOn.includes(other.id))]),
  );
}

/**
 * The sub tasks in the order they are drawn: next is always the first one, in table
 * order, whose dependencies are all drawn. Those in a cycle, and what waits for them,
 * come last in table order.
 */
export function orderSubTasks(subTasks: SubTask[]): SubTask[] {
  const rows = dependencyRows(subTasks);
  const drawn = new Set<SubTask>();
  const isReady = (sub: SubTask) =>
    !drawn.has(sub) && (rows.get(sub) ?? []).every((dep) => drawn.has(dep));
  for (let next = subTasks.find(isReady); next; next = subTasks.find(isReady)) drawn.add(next);
  return [...drawn, ...subTasks.filter((sub) => !drawn.has(sub))];
}

/**
 * The sub tasks that can be built at the same time as another one of the ticket: some
 * other sub task neither waits for it nor is waited for by it, directly or through others.
 */
export function parallelSubTasks(subTasks: SubTask[]): Set<SubTask> {
  const rows = dependencyRows(subTasks);
  const upstream = new Map(
    subTasks.map((sub) => {
      const found = new Set(rows.get(sub));
      // A set visits what is added to it while it is walked, each row once.
      for (const dep of found) for (const next of rows.get(dep) ?? []) found.add(next);
      return [sub, found];
    }),
  );
  return new Set(
    subTasks.filter((a) =>
      subTasks.some((b) => b !== a && !upstream.get(a)?.has(b) && !upstream.get(b)?.has(a)),
    ),
  );
}

/** Background class of a progress segment, coloured as its sub task's marker. */
export const SEGMENT_CLASS: Record<SubTaskTone, string> = {
  done: 'bg-success',
  progress: 'bg-info',
  promoted: 'bg-primary',
  todo: 'bg-base-300',
};

/**
 * SSR/test-safe reduced-motion probe. Returns false when `window` or
 * `matchMedia` is absent, and never throws — a missing/absent matchMedia must not
 * break the SSE render path. Used to guard the JS FLIP (skip transforms) while the
 * static arrival tint + ARIA announcement still fire.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * The scheme allow-list for a pull request link. Returns the normalized href ONLY
 * when the value is a non-empty `http:`/`https:` URL; otherwise null (rejecting
 * `javascript:`/`data:`/`vbscript:`/`file:` and protocol-relative `//host`).
 * The caller renders the anchor iff this returns non-null.
 */
export function safeHttpUrl(raw: string | undefined | null): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (trimmed.startsWith('//')) return null; // protocol-relative — reject
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  return url.href;
}

/**
 * Treat empty / whitespace-only optional strings as ABSENT. Used to gate the `notes` block and any optional string field.
 */
export function hasText(value: string | undefined | null): value is string {
  return value != null && value.trim().length > 0;
}

/**
 * The dependencies that hold a ticket back: those on the board whose status is not
 * Done, in the ticket's order, each once. A key the board does not have never blocks.
 */
export function blockingDependencies(
  dependsOn: string[],
  find: (key: string) => BoardTicket | undefined,
): BoardTicket[] {
  return [...new Set(dependsOn)].flatMap((key) => {
    const dep = find(key);
    return dep && dep.status !== 'Done' ? [dep] : [];
  });
}

/** The state of a card's dependency badge. */
export type DependencyBadge =
  | { kind: 'blocked'; blockers: BoardTicket[] }
  | { kind: 'cleared' | 'off-board'; keys: string[] };

/**
 * What a card says about the tickets it waits for: blocked while one on the board is
 * not Done; otherwise "after" its keys, cleared when every one is Done on the board
 * and off-board when any is not on it. Null when it waits for nothing.
 */
export function dependencyBadge(
  dependsOn: string[],
  find: (key: string) => BoardTicket | undefined,
): DependencyBadge | null {
  const keys = [...new Set(dependsOn)];
  if (keys.length === 0) return null;
  const blockers = blockingDependencies(keys, find);
  if (blockers.length > 0) return { kind: 'blocked', blockers };
  return { kind: keys.every((key) => find(key)) ? 'cleared' : 'off-board', keys };
}

/** A PRD, FDD or ADR in force: approved, with or without corrections. */
export function isInForce(status: string): boolean {
  return status === 'approved' || status === 'amended';
}

/** A requirement reference that leads a line, as `PRD-0001#FR-01: the rest`. */
export interface RequirementLead {
  doc: string;
  requirement: string;
  rest: string;
}

const LEAD_RE = /^((?:HLD|PRD|FDD|ADR)-\d{4})#([A-Za-z0-9-]+):\s*([\s\S]*)$/;

/** Splits a leading requirement reference and its colon off a line; null when it has none. */
export function requirementLead(text: string): RequirementLead | null {
  const m = LEAD_RE.exec(text);
  return m ? { doc: m[1], requirement: m[2], rest: m[3] } : null;
}
