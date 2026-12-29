// Card — the ticket scan unit. The card face is a single click target that shows the
// ticket's identity (key + name) and a few tags: its HLD, how many tickets it depends
// on, and how far its sub tasks are. Everything heavier is read in the Board-level
// TicketModal opened by `onOpen`. The trigger is a native <button> (button semantics,
// keyboard-operable), and opening is view-state only — no mutation, no disk write.
//
// Absence renders NOTHING: no "—"/"None" placeholder for an absent field. All strings
// render as TEXT NODES (React auto-escape) — no dangerouslySetInnerHTML, no
// markdown-to-HTML.

import type { BoardTicket } from '@/lib/tickets/types';
import { STATUS_ARRIVE, STATUS_LEFT } from './ui';

interface CardProps {
  ticket: BoardTicket;
  /**
   * One-shot arrival highlight. EPHEMERAL UI state only — a brief settle/pulse tint in
   * the new column's status color that auto-expires (~2s) via a Board timer. Never a
   * persistent model flag.
   */
  arriving: boolean;
  /** Open the detail modal for this ticket (Board owns the selection state). */
  onOpen: (ticket: BoardTicket) => void;
}

/** A sub task counts as settled when it is done or was promoted to its own ticket. */
export function settledSubTasks(ticket: BoardTicket): number {
  return ticket.subTasks.filter((s) => s.status === 'done' || s.status.startsWith('promoted to '))
    .length;
}

export function Card({ ticket, arriving, onOpen }: CardProps) {
  const depCount = ticket.dependsOn.length;
  const subTasks = ticket.subTasks.length;
  const hasMeta = Boolean(ticket.hld) || depCount > 0 || subTasks > 0;

  return (
    // Thin LEFT status edge (accent only), lighter card surface over the slate column.
    // `data-ticket-key` is the STABLE handle Board's FLIP measures by: a live move
    // re-parents this element across column DOM subtrees, so the animation is keyed to
    // the ticket, not to a held (stale) node ref. When `arriving`, the one-shot tint
    // classes fire; `motion-reduce:animate-none` drops the pulse motion under reduced
    // motion while globals.css keeps the static tint.
    <article
      data-ticket-key={ticket.key}
      className={`card card-sm border-l-4 bg-base-100 shadow-sm ${STATUS_LEFT[ticket.status]} ${
        arriving ? `kodi-arriving ${STATUS_ARRIVE[ticket.status]} motion-reduce:animate-none` : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(ticket)}
        className="flex w-full cursor-pointer flex-col gap-2 p-3 text-left"
      >
        <span className="flex items-baseline gap-2">
          <span className="font-mono text-xs break-words opacity-70">{ticket.key}</span>
          <span className="font-semibold break-words">{ticket.name}</span>
        </span>

        {hasMeta && (
          <span className="flex flex-wrap gap-1">
            {ticket.hld && <span className="badge badge-sm badge-ghost">{ticket.hld}</span>}
            {depCount > 0 && <span className="badge badge-sm badge-ghost">{depCount} deps</span>}
            {subTasks > 0 && (
              <span className="badge badge-sm badge-outline">
                {settledSubTasks(ticket)}/{subTasks} sub tasks
              </span>
            )}
          </span>
        )}
      </button>
    </article>
  );
}
