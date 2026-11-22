import type { TicketTrack } from './templates/ticket.js';

/**
 * What a ticket's track asks of its build. The build reads this instead of judging the
 * ticket again at run time; the human already approved the track in the ticket table.
 * The scoped gate and the invariants (Done, the full gate, forced pushes, Accepted
 * ADRs) are absent on purpose: the hooks and the CLI hold them on every track.
 */
export interface TrackProcedure {
  reviewer: boolean;
  /** `when-ui`: only when the slice creates or changes rendered output. */
  designer: false | 'when-ui';
  /** A human looks at the result before the PR opens. */
  checkpoint: boolean;
}

export const TRACK_PROCEDURES: Record<TicketTrack, TrackProcedure> = {
  trivial: { reviewer: false, designer: false, checkpoint: false },
  standard: { reviewer: true, designer: 'when-ui', checkpoint: false },
  risky: { reviewer: true, designer: 'when-ui', checkpoint: true },
};

export function renderProcedure(key: string, track: TicketTrack): string {
  const p = TRACK_PROCEDURES[track];
  return [
    `${key}  track: ${track}`,
    `  ui-designer: ${p.designer ? 'when the slice creates or changes rendered UI' : 'no'}`,
    `  reviewer:    ${p.reviewer ? 'yes — the diff and the numbered criteria, nothing else' : 'no'}`,
    `  checkpoint:  ${p.checkpoint ? 'yes — the human sees the result before the PR' : 'no'}`,
    '  gate:        scoped to the diff, every track (Stop hook, kodi gate --scoped)',
  ].join('\n');
}
