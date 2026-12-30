'use client';

// Board — the tickets of a project: a horizontal row of fixed columns, one per status,
// in a fixed order (never reordered by data). This client component hosts the ticket
// sheet and the document sheet over it, both kept in the URL, the ephemeral
// arrival-highlight state, the FLIP position transition, and the single ARIA live region.
//
// All live-update polish sits ON TOP of the existing key-based render path: cards are
// keyed by ticket.key so a move re-parents (not recreates) the element, and expansion
// stays keyed by ticket.key so it survives a move. Nothing here touches the
// SSE transport (that is LiveBoard) or adds a field to the model.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BoardModel, BoardTicket, TicketStatus } from '@/lib/tickets/types';
import { ArtifactSheet } from './ArtifactSheet';
import { Column } from './Column';
import { TicketSheet } from './TicketSheet';
import { prefersReducedMotion } from './ui';
import { useTicketSheetHistory } from './useArtifactHistory';

/** How long the one-shot arrival highlight lingers before it self-decays. */
const ARRIVAL_MS = 2000;
/** FLIP position-transition duration. */
const FLIP_MS = 300;

export function Board({
  model,
  project = '',
  initialTicket = null,
  initialDoc = null,
}: {
  model: BoardModel;
  /** The kodi project, whose documents the document sheet reads. */
  project?: string;
  /** The ticket the URL names (`?ticket=`), open on load when it is on the board. */
  initialTicket?: string | null;
  /** The document the URL names over it (`&doc=`). */
  initialDoc?: string | null;
}) {
  const sheets = useTicketSheetHistory(initialTicket, initialDoc);
  const { drop } = sheets;
  const openKey = sheets.ticket.current;

  // Every ticket in board order (column, then card) and by key.
  const tickets = useMemo(() => model.columns.flatMap((column) => column.tickets), [model]);
  const ticketsByKey = useMemo(() => new Map(tickets.map((t) => [t.key, t])), [tickets]);
  const findTicket = useCallback((key: string) => ticketsByKey.get(key), [ticketsByKey]);

  // Sub task rows opened in the ticket sheet, kept while the page lives: across tickets,
  // the document sheet over it, and closing and reopening the sheet. Never in the URL.
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());
  const toggleRow = useCallback((rowKey: string) => {
    setOpenRows((rows) => {
      const next = new Set(rows);
      if (!next.delete(rowKey)) next.add(rowKey);
      return next;
    });
  }, []);

  // The open ticket as last seen on the board: one that leaves it on a live update
  // stays open with what it last held.
  const live = openKey ? ticketsByKey.get(openKey) : undefined;
  const [lastSeen, setLastSeen] = useState<BoardTicket | null>(live ?? null);
  if (live && live !== lastSeen) setLastSeen(live);
  const shown = live ?? (lastSeen?.key === openKey ? lastSeen : null);

  // A ticket reached by loading the page or walking the history must be on the board;
  // one that is not opens nothing, leaves the URL without an entry, and is named in a
  // warning. A live update does not run this: only a change of the open key does.
  const [missing, setMissing] = useState<string | null>(null);
  const boardKeys = useRef(ticketsByKey);
  useEffect(() => {
    boardKeys.current = ticketsByKey;
  }, [ticketsByKey]);
  const named = useRef(initialTicket);
  useEffect(() => {
    const key = openKey ?? named.current;
    named.current = null;
    if (key === null || boardKeys.current.has(key)) return;
    drop();
    setMissing(key);
  }, [openKey, drop]);

  // Ephemeral arrival-highlight state: a Set of ticket.key values currently
  // pulsing, each cleared by its own ~2s timer. This is VIEW state only — there is NO
  // persistent "changed"/"unread" flag on BoardTicket/BoardModel.
  const [arrivingKeys, setArrivingKeys] = useState<Set<string>>(() => new Set());
  // Single polite announcement string, composed ONLY from ticket.key + the
  // existing status label — no new projected field.
  const [announcement, setAnnouncement] = useState('');

  // The grid element the FLIP measures within (queried by [data-ticket-key]).
  const gridRef = useRef<HTMLDivElement>(null);
  // Previous status per ticket.key — to detect a column change between renders.
  const prevStatusRef = useRef<Map<string, TicketStatus> | null>(null);
  // Previous card geometry per ticket.key — the FLIP "first" rects.
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  // Pending arrival timers, keyed by ticket.key, so we can clear them on unmount.
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // Detect moves, run the FLIP, fire the arrival highlight + the polite
  // announcement. Runs before paint so the inverse transform lands with no flash.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const nodes = grid.querySelectorAll<HTMLElement>('[data-ticket-key]');

    // "Last" rects — measured BEFORE any transform is applied, so this doubles as both
    // the FLIP end position and the snapshot for the next render.
    const lastRects = new Map<string, DOMRect>();
    nodes.forEach((node) => {
      const key = node.dataset.ticketKey;
      if (key) lastRects.set(key, node.getBoundingClientRect());
    });

    const prevStatus = prevStatusRef.current;
    const firstRects = prevRectsRef.current;

    // Which tickets changed column since the last render.
    const currentStatus = new Map<string, TicketStatus>();
    const moved: Array<{ key: string; status: TicketStatus }> = [];
    for (const column of model.columns) {
      for (const ticket of column.tickets) {
        currentStatus.set(ticket.key, ticket.status);
        const before = prevStatus?.get(ticket.key);
        if (before !== undefined && before !== ticket.status) {
          moved.push({ key: ticket.key, status: ticket.status });
        }
      }
    }

    if (moved.length > 0) {
      const reduced = prefersReducedMotion();

      // inverse-transform then transition back to rest. Geometry (numbers)
      // only; never derived from ticket string content. skip entirely under
      // reduced motion so the card simply appears in its new column (no slide).
      if (!reduced) {
        nodes.forEach((node) => {
          const key = node.dataset.ticketKey;
          if (!key) return;
          const first = firstRects.get(key);
          const last = lastRects.get(key);
          if (!first || !last) return;
          const dx = first.left - last.left;
          const dy = first.top - last.top;
          if (dx === 0 && dy === 0) return;

          // Invert: pin the element at its old position with no transition.
          node.style.transition = 'none';
          node.style.transform = `translate(${dx}px, ${dy}px)`;

          // Play: on the next frame, transition the transform away to its new home.
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              const clear = () => {
                node.style.transition = '';
                node.style.transform = '';
              };
              node.addEventListener('transitionend', clear, { once: true });
              node.style.transition = `transform ${FLIP_MS}ms ease`;
              node.style.transform = '';
            });
          });
        });
      }

      // arrival highlight + announcement. Deferred to the next frame so the
      // state updates are not dispatched synchronously inside the layout effect (React
      // cascading-render guard); the FLIP above has already started the move motion, so
      // a one-frame-later pulse is imperceptible. Fires under reduced motion too
      // (globals.css keeps a static tint there). Each key is cleared by its own ~2s timer.
      requestAnimationFrame(() => {
        setArrivingKeys((prev) => {
          const next = new Set(prev);
          for (const m of moved) next.add(m.key);
          return next;
        });
        for (const m of moved) {
          const existing = timersRef.current.get(m.key);
          if (existing) clearTimeout(existing);
          const timer = setTimeout(() => {
            timersRef.current.delete(m.key);
            setArrivingKeys((prev) => {
              if (!prev.has(m.key)) return prev;
              const next = new Set(prev);
              next.delete(m.key);
              return next;
            });
          }, ARRIVAL_MS);
          timersRef.current.set(m.key, timer);
        }

        // ONE polite announcement, terse and combined for a multi-move update.
        // Text is JSX-escaped downstream; key + verbatim status label only.
        setAnnouncement(moved.map((m) => `${m.key} moved to ${m.status}.`).join(' '));
      });
    }

    prevRectsRef.current = lastRects;
    prevStatusRef.current = currentStatus;
  }, [model]);

  // Clean up any still-pending arrival timers on unmount.
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  // The empty-board hint is derived: every column has 0 tickets.
  const isEmptyBoard = model.columns.every((col) => col.tickets.length === 0);

  return (
    <main className="flex h-full flex-col gap-4 px-6 py-5">
      <h1 className="text-lg font-semibold">Tickets</h1>

      {/*
        the ONE polite, visually-hidden live region for the whole board. A move
        (or a burst of moves) is announced here as a single terse message; column-count
        changes are conveyed by the same announcement (no per-count region → no chatter).
        Polite, never assertive: the move is confirmation, not an alert.
      */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {missing !== null && (
        <div role="alert" className="alert alert-soft alert-warning text-sm">
          <span className="break-words">
            {missing} is not on this board. It may have been removed, or the link is from another
            project.
          </span>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => setMissing(null)}>
            Dismiss
          </button>
        </div>
      )}

      {isEmptyBoard && <EmptyBoardHint />}

      <div ref={gridRef} className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-2">
        {model.columns.map((column, i) => (
          <Column
            key={column.status}
            column={column}
            headingId={`col-heading-${i}`}
            arrivingKeys={arrivingKeys}
            findTicket={findTicket}
            // Opening a card from the board starts a new trail holding only it.
            onOpen={(ticket) => sheets.ticket.open(ticket.key)}
          />
        ))}
      </div>

      {shown && (
        <TicketSheet
          ticket={shown}
          tickets={tickets}
          nav={sheets.ticket}
          onOpenDocument={sheets.doc.open}
          covered={sheets.doc.current !== null}
          gone={!live}
          openRows={openRows}
          onToggleRow={toggleRow}
        />
      )}
      {shown && (
        <ArtifactSheet project={project} nav={sheets.doc} version={model} over={shown.key} />
      )}
    </main>
  );
}

/**
 * Board-level empty hint. Informational — a plain `alert` WITHOUT
 * an error color, so it stays visually distinct from the in-column "No tickets"
 * and the problem-styled read error.
 */
function EmptyBoardHint() {
  return (
    <div
      role="status"
      className="alert border border-dashed border-base-300 bg-base-100 text-base-content/80"
    >
      <div className="flex flex-col">
        <span className="font-medium">No tickets yet.</span>
        <span className="text-sm">
          <code className="font-mono">/kodi-tasks</code> creates them from an approved HLD.
        </span>
      </div>
    </div>
  );
}
