// Card — the ticket scan unit. The card face is a single click target that shows the
// ticket's identity (key + name), its HLD, how far its sub tasks are (a bar), and the
// tickets it waits for. Everything heavier is read in the Board-level
// TicketModal opened by `onOpen`. The trigger is a native <button> (button semantics,
// keyboard-operable), and opening is view-state only — no mutation, no disk write.
//
// Absence renders NOTHING: no "—"/"None" placeholder for an absent field. All strings
// render as TEXT NODES (React auto-escape) — no dangerouslySetInnerHTML, no
// markdown-to-HTML.

import type { BoardTicket } from '@/lib/tickets/types';
import { STATUS_ARRIVE } from './ui';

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
  const subTasks = ticket.subTasks.length;
  const settled = settledSubTasks(ticket);

  return (
    // `data-ticket-key` is the STABLE handle Board's FLIP measures by: a live move
    // re-parents this element across column DOM subtrees, so the animation is keyed to
    // the ticket, not to a held (stale) node ref. When `arriving`, the one-shot tint
    // classes fire; `motion-reduce:animate-none` drops the pulse motion under reduced
    // motion while globals.css keeps the static tint.
    <article
      data-ticket-key={ticket.key}
      className={`rounded-box border border-base-300 bg-base-100 hover:border-base-content/30 ${
        arriving ? `kodi-arriving ${STATUS_ARRIVE[ticket.status]} motion-reduce:animate-none` : ''
      }`}
    >
      <button
        type="button"
        onClick={() => onOpen(ticket)}
        aria-label={`${ticket.key} ${ticket.name}`}
        className="flex w-full cursor-pointer flex-col gap-2 px-3 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 font-mono text-xs opacity-60">
          <span className="break-words">{ticket.key}</span>
          {ticket.hld && <span className="ml-auto">{ticket.hld}</span>}
        </span>
        <span className="font-medium break-words">{ticket.name}</span>

        {subTasks > 0 && (
          <span className="flex items-center gap-2" title={`${settled} of ${subTasks} sub tasks settled`}>
            <progress className="progress progress-primary h-1 flex-1" value={settled} max={subTasks} />
            <span className="text-xs opacity-60">
              {settled}/{subTasks}
            </span>
          </span>
        )}
        {ticket.dependsOn.length > 0 && (
          <span className="text-xs opacity-60">
            after <span className="font-mono">{ticket.dependsOn.join(', ')}</span>
          </span>
        )}
      </button>
    </article>
  );
}
