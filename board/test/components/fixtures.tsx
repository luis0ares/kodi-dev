// Deterministic in-memory fixtures for the UI component tests. No fs, no network —
// just plain `BoardModel` / `BoardTicket` objects. `makeTicket` returns the minimal
// valid card and every field is overridable, so each test builds exactly the shape it
// needs (rich card, card with sub tasks, hostile pull request link…).

import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Card } from '@/app/components/Card';
import type { BoardModel, BoardTicket } from '@/lib/tickets/types';
import { TICKET_STATUSES } from '@/lib/tickets/types';

/** The column labels in their fixed render order. */
export const ORDERED_LABELS = ['Pending', 'In progress', 'To review', 'Done'] as const;

/** A minimal, valid card (no optional fields set). Fully overridable. */
export function makeTicket(overrides: Partial<BoardTicket> = {}): BoardTicket {
  return {
    key: 'TASK-0001',
    name: 'A ticket name',
    status: 'Pending',
    dependsOn: [],
    derivedFrom: ['PRD-0001'],
    relatedAdrs: [],
    what: 'What must be done.',
    why: 'Why it matters.',
    inScope: ['The board renders.'],
    outOfScope: [],
    acceptanceCriteria: ['The board renders.'],
    subTasks: [],
    technicalNotes: [],
    cited: [],
    ...overrides,
  };
}

/** The empty board: every column present, each with zero tickets. */
export function emptyBoardModel(): BoardModel {
  return { columns: TICKET_STATUSES.map((status) => ({ status, tickets: [] })) };
}

/**
 * Build a model, distributing the given tickets into their columns by
 * `ticket.status` (columns with no tickets still render).
 */
export function boardWith(...tickets: BoardTicket[]): BoardModel {
  return {
    columns: TICKET_STATUSES.map((status) => ({
      status,
      tickets: tickets.filter((t) => t.status === status),
    })),
  };
}

const noop = () => {};

/**
 * Render a single `Card` with a controlled `arriving` prop and a no-op open handler.
 * `board` is the tickets its dependencies are looked up in (none by default).
 * `arriving` defaults to false (the one-shot arrival highlight is off unless a test
 * opts in). The card face is identity + tags only; the heavier fields live in the
 * Board-level ticket sheet, so single-Card tests assert the face, and sheet behavior
 * is covered through the full <Board> render.
 */
export function renderCard(
  ticket: BoardTicket,
  { board = [], arriving = false }: { board?: BoardTicket[]; arriving?: boolean } = {},
) {
  const byKey = new Map(board.map((t) => [t.key, t]));
  return render(
    <Card
      ticket={ticket}
      findTicket={(key) => byKey.get(key)}
      arriving={arriving}
      onOpen={noop}
    />,
  );
}

/** Cast a Next segment component (typed as prop-less) so tests may pass props. */
export function asComponent<P>(component: unknown): (props: P) => ReactElement {
  return component as (props: P) => ReactElement;
}
