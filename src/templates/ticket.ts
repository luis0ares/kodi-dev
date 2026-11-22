import { z } from 'zod';

/**
 * The ticket template IS this schema. A draft is validated against it before
 * anything is written or sent to a provider. Same philosophy as the PR
 * template: the typed model is the single source of truth for a ticket's shape.
 */

export const TICKET_STATUSES = ['Pending', 'In progress', 'To review', 'Done'] as const;

export const TicketStatusSchema = z.enum(TICKET_STATUSES);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

/**
 * How much ceremony a ticket's build pays. A track selects procedures — whether a
 * reviewer, a designer, a human checkpoint run. It never relaxes an invariant: those
 * live in the CLI and the hooks, and no track switches them off.
 */
export const TICKET_TRACKS = ['trivial', 'standard', 'risky'] as const;
export const TicketTrackSchema = z.enum(TICKET_TRACKS);
export type TicketTrack = z.infer<typeof TicketTrackSchema>;

export const TicketDriversSchema = z.object({
  /** PRD this ticket advances, e.g. "docs/prd/0001". */
  prd: z.string().optional(),
  /** Governing ADR(s), e.g. ["docs/adr/0003"]. */
  adr: z.array(z.string()).default([]),
  /** Security finding remediated, e.g. "docs/security/AUTH-014". */
  security: z.string().optional(),
});
export type TicketDrivers = z.infer<typeof TicketDriversSchema>;

/**
 * A ticket draft as authored (before a key/slug is assigned by the provider).
 * `key` and `slug` are optional here and filled in on create.
 */
export const TicketSchema = z.object({
  key: z
    .string()
    .regex(/^(?:[A-Z][A-Z0-9]*-)?\d+$/, 'key must look like 123, or PREFIX-123')
    .optional(),
  title: z.string().min(3, 'title must be at least 3 characters'),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'slug must be kebab-case')
    .optional(),
  status: TicketStatusSchema.default('Pending'),
  summary: z.string().min(1, 'summary is required'),
  acceptanceCriteria: z
    .array(z.string().min(1))
    .min(1, 'at least one acceptance criterion is required'),
  nonGoals: z.array(z.string().min(1)).default([]),
  /** Ticket keys that must reach Done before this one can start. */
  dependencies: z.array(z.string()).default([]),
  /** Proposed by tasks-writer, approved by the human; a hand-made ticket is standard. */
  track: TicketTrackSchema.default('standard'),
  /**
   * The repo paths (or globs) the slice will touch. Two tickets build in parallel only
   * when their touch sets are disjoint; an empty set is unknown and builds alone.
   */
  touch: z.array(z.string().min(1)).default([]),
  drivers: TicketDriversSchema.default({}),
  /** Linked pull request (branch, URL, or id) — set by `link-pr` / `hand-off`. */
  prUrl: z.string().optional(),
  notes: z.string().optional(),
});

export type TicketInput = z.input<typeof TicketSchema>;
export type Ticket = z.infer<typeof TicketSchema>;

/** A fully-persisted ticket always has a key and slug. */
export type StoredTicket = Ticket & { key: string; slug: string };

/** Canonical width of the numeric part of a local ticket key — matches the
 * zero-padding `LocalTicketProvider.nextId` mints (`KODI-001`, not `KODI-1`). */
export const KEY_NUM_WIDTH = 3;

/**
 * Normalize a ticket-key reference to the canonical generated form so a hand-typed
 * `KODI-1` resolves against the generated `KODI-001` — whether it is a dependency
 * key or the `<key>` argument of a lookup command (get / set-status / start / …).
 * Only values shaped like a prefixed key (`<PREFIX>-<digits>`) are touched: the
 * prefix is upper-cased and the number zero-padded to {@link KEY_NUM_WIDTH}. Bare
 * numeric ids (Azure work-item numbers) and any other free-form
 * text are returned trimmed but otherwise unchanged, so this is safe on every
 * provider.
 */
export function canonicalizeTicketKey(ref: string): string {
  const trimmed = ref.trim();
  const m = /^([A-Za-z][A-Za-z0-9]*)-0*(\d+)$/.exec(trimmed);
  if (!m) return trimmed;
  return `${m[1].toUpperCase()}-${m[2].padStart(KEY_NUM_WIDTH, '0')}`;
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

/** Render the human-readable markdown body for a stored ticket. */
export function renderTicketMarkdown(t: StoredTicket): string {
  const lines: string[] = [];
  lines.push(`# ${t.key} — ${t.title}`, '');
  lines.push(`**Status:** ${t.status}`);
  lines.push(`**Track:** ${t.track}`);
  if (t.dependencies.length) {
    lines.push(`**Depends on:** ${t.dependencies.join(', ')}`);
  }
  const drivers: string[] = [];
  if (t.drivers.prd) drivers.push(`PRD ${t.drivers.prd}`);
  if (t.drivers.adr.length) drivers.push(`ADR ${t.drivers.adr.join(', ')}`);
  if (t.drivers.security) drivers.push(`Security ${t.drivers.security}`);
  if (drivers.length) lines.push(`**Drivers:** ${drivers.join(' · ')}`);
  if (t.prUrl) lines.push(`**PR:** ${t.prUrl}`);
  lines.push('', '## Summary', '', t.summary, '');
  lines.push('## Acceptance criteria', '');
  for (const ac of t.acceptanceCriteria) lines.push(`- [ ] ${ac}`);
  lines.push('');
  if (t.touch.length) {
    lines.push('## Touch', '');
    for (const p of t.touch) lines.push(`- \`${p}\``);
    lines.push('');
  }
  if (t.nonGoals.length) {
    lines.push('## Non-goals', '');
    for (const ng of t.nonGoals) lines.push(`- ${ng}`);
    lines.push('');
  }
  if (t.notes) lines.push('## Notes', '', t.notes, '');
  return (
    lines
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trimEnd() + '\n'
  );
}
