// Column — one status track, sitting in a horizontally-scrollable row so tracks keep a
// stable width instead of squeezing. Always renders with header + live count, even
// when empty. Header is a semantic <h2> with the VERBATIM enum label beside the
// status's colored dot. Body is independently vertically scrollable with the header
// staying visible. Empty column shows the quiet in-column "No tickets" placeholder —
// the ONE intentional placeholder in the system.

import type { BoardColumn, BoardTicket } from '@/lib/tickets/types';
import { StatusDot } from './Documents';
import { Card } from './Card';

interface ColumnProps {
  column: BoardColumn;
  headingId: string;
  /** Ephemeral set of ticket.key values currently showing the arrival highlight. */
  arrivingKeys: Set<string>;
  /** The board ticket a key names, or undefined when it is not on the board. */
  findTicket: (key: string) => BoardTicket | undefined;
  /** Open the ticket sheet for a ticket (Board owns the selection state). */
  onOpen: (ticket: BoardTicket) => void;
}

export function Column({ column, headingId, arrivingKeys, findTicket, onOpen }: ColumnProps) {
  const count = column.tickets.length;

  return (
    <section
      role="group"
      aria-labelledby={headingId}
      className="flex min-h-0 w-1/4 min-w-64 shrink-0 flex-col"
    >
      <div className="flex items-center gap-2 px-1 pb-2">
        <StatusDot status={column.status} />
        <h2 id={headingId} className="text-sm font-semibold">
          {column.status}
        </h2>
        <span className="text-sm opacity-60" data-column-count>
          {count}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-2">
        {count === 0 ? (
          <p className="rounded-box border border-dashed border-base-300 p-3 text-center text-xs text-base-content/50">
            No tickets
          </p>
        ) : (
          column.tickets.map((ticket) => (
            <Card
              key={ticket.key}
              ticket={ticket}
              findTicket={findTicket}
              arriving={arrivingKeys.has(ticket.key)}
              onOpen={onOpen}
            />
          ))
        )}
      </div>
    </section>
  );
}
