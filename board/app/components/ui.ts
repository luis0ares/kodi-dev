// Shared presentational helpers for the board UI: the color of each status and a few
// render rules. No data access, no mutation — pure mapping and validation.

import type { BoardTicket, TicketStatus } from '@/lib/tickets/types';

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

/** Badge color of a sub task's status; `promoted to …` and anything else stay neutral. */
export const SUB_TASK_BADGE: Record<string, string> = {
  todo: 'badge-ghost',
  'in progress': 'badge-info',
  done: 'badge-success',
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
 * Done, in the ticket's order. A key the board does not have never blocks.
 */
export function blockingDependencies(
  dependsOn: string[],
  find: (key: string) => BoardTicket | undefined,
): BoardTicket[] {
  return dependsOn.flatMap((key) => {
    const dep = find(key);
    return dep && dep.status !== 'Done' ? [dep] : [];
  });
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
