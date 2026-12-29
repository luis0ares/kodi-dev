// Shared presentational helpers for the board UI: the color of each status and a few
// render rules. No data access, no mutation — pure mapping and validation.

import type { TicketStatus } from '@/lib/tickets/types';

// Status → daisyUI semantic color. daisyUI SEMANTIC classes only (never raw
// Tailwind palette). `primary` is RESERVED for the prUrl link accent, so no
// status claims it. Full class literals so Tailwind's JIT scanner picks them up.

/** Count-badge color per status (the tinted accent). */
export const STATUS_BADGE: Record<TicketStatus, string> = {
  Pending: 'badge-neutral',
  'In progress': 'badge-info',
  'To review': 'badge-warning',
  Done: 'badge-success',
};

/** Column thin TOP status edge color. */
export const STATUS_TOP: Record<TicketStatus, string> = {
  Pending: 'border-t-neutral',
  'In progress': 'border-t-info',
  'To review': 'border-t-warning',
  Done: 'border-t-success',
};

/** Card thin LEFT status edge color. */
export const STATUS_LEFT: Record<TicketStatus, string> = {
  Pending: 'border-l-neutral',
  'In progress': 'border-l-info',
  'To review': 'border-l-warning',
  Done: 'border-l-success',
};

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

/** Badge color per document status; a status the board does not know stays neutral. */
export const DOCUMENT_BADGE: Record<string, string> = {
  draft: 'badge-neutral',
  review: 'badge-warning',
  approved: 'badge-success',
  deprecated: 'badge-error',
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
