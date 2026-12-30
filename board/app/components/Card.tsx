// Card — the ticket scan unit. The card face is a single click target that shows the
// ticket's identity (key + name), its HLD, how far its sub tasks are (one segment per
// sub task, coloured as its timeline marker), and a badge for the tickets it waits
// for: red "Blocked by" while one on the board is not Done, a neutral "after"
// otherwise. Everything heavier is read in the Board-level ticket sheet opened by
// `onOpen`. The trigger is a native <button> (button semantics, keyboard-operable),
// the badge is part of it, and opening is view-state only — no mutation, no disk write.
//
// Absence renders NOTHING: no "—"/"None" placeholder for an absent field. All strings
// render as TEXT NODES (React auto-escape) — no dangerouslySetInnerHTML, no
// markdown-to-HTML.

import type { BoardTicket } from '@/lib/tickets/types';
import {
  SEGMENT_CLASS,
  STATUS_ARRIVE,
  dependencyBadge,
  isSettledSubTask,
  subTaskTone,
  type DependencyBadge,
} from './ui';

interface CardProps {
  ticket: BoardTicket;
  /** The board ticket a key names, or undefined when it is not on the board. */
  findTicket: (key: string) => BoardTicket | undefined;
  /**
   * One-shot arrival highlight. EPHEMERAL UI state only — a brief settle/pulse tint in
   * the new column's status color that auto-expires (~2s) via a Board timer. Never a
   * persistent model flag.
   */
  arriving: boolean;
  /** Open the ticket sheet for this ticket (Board owns the selection state). */
  onOpen: (ticket: BoardTicket) => void;
}

/** How many of a ticket's sub tasks are settled: done or promoted to their own ticket. */
export function settledSubTasks(ticket: BoardTicket): number {
  return ticket.subTasks.filter((s) => isSettledSubTask(s.status)).length;
}

export function Card({ ticket, findTicket, arriving, onOpen }: CardProps) {
  const subTasks = ticket.subTasks.length;
  const settled = settledSubTasks(ticket);
  const badge = dependencyBadge(ticket.dependsOn, findTicket);
  const label =
    badge?.kind === 'blocked'
      ? `${ticket.key} ${ticket.name}, blocked by ${badge.blockers.map((b) => b.key).join(', ')}`
      : `${ticket.key} ${ticket.name}`;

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
        aria-label={label}
        className="flex w-full cursor-pointer flex-col gap-2 px-3 py-2.5 text-left"
      >
        <span className="flex items-center gap-2 font-mono text-xs opacity-60">
          <span className="break-words">{ticket.key}</span>
          {ticket.hld && <span className="ml-auto">{ticket.hld}</span>}
        </span>
        <span className="font-medium break-words">{ticket.name}</span>

        {subTasks > 0 && (
          <span
            className="flex items-center gap-2"
            title={`${settled} of ${subTasks} sub tasks settled`}
          >
            <span data-segments="" aria-hidden="true" className="flex flex-1 gap-0.5">
              {ticket.subTasks.map((sub, i) => {
                const tone = subTaskTone(sub.status);
                return (
                  <span
                    key={i}
                    data-tone={tone}
                    className={`h-1 flex-1 rounded-sm ${SEGMENT_CLASS[tone]}`}
                  />
                );
              })}
            </span>
            <span className="text-xs opacity-60">
              {settled}/{subTasks}
            </span>
          </span>
        )}
        {badge && <Badge badge={badge} />}
      </button>
    </article>
  );
}

const PILL = 'inline-flex max-w-full items-center self-start rounded-full border text-[11.5px]';

/** The card's dependency badge; drawn inside the card's button, never its own control. */
function Badge({ badge }: { badge: DependencyBadge }) {
  if (badge.kind === 'blocked') {
    const { blockers } = badge;
    const one = blockers.length === 1 ? blockers[0] : null;
    return (
      <span
        data-badge="blocked"
        title={`Waiting on ${blockers.map((b) => b.key).join(', ')}`}
        className={`${PILL} gap-1.5 border-error/35 bg-error/10 py-[3px] pr-[9px] pl-[7px] leading-tight font-semibold text-error`}
      >
        <LockIcon />
        Blocked by{' '}
        <span className="font-mono font-medium">
          {one ? one.key : `${blockers.length} tickets`}
        </span>
        {one && <span className="kd-status kd-dot-only" data-status={one.status} aria-hidden="true" />}
      </span>
    );
  }
  const cleared = badge.kind === 'cleared';
  return (
    <span
      data-badge={badge.kind}
      className={`${PILL} gap-[5px] bg-base-100 px-2 py-0.5 text-base-content/60 ${
        cleared ? 'border-base-300' : 'border-dashed border-base-content/25'
      }`}
    >
      after <span className="font-mono break-all">{badge.keys.join(', ')}</span>
      {cleared && <CheckIcon />}
    </span>
  );
}

function LockIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon="lock"
      className="flex-none"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="11"
      height="11"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon="check"
      className="flex-none text-success"
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
