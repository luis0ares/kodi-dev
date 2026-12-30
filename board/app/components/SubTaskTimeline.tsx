'use client';

// SubTaskTimeline — a ticket's sub tasks as a vertical timeline: one rail, one marker
// per sub task in table order, the rail green below what is settled, and a header bar
// with one segment per sub task and "N of M settled". A row with notes is a native
// button that opens the whole note in place; a row without notes is not a control.
// A promoted sub task shows its target as a ticket chip when the target is on the
// board, plain text otherwise.
//
// Read-only. Every string renders as a text node; a note is drawn through the inline
// renderer (bold, inline code, IDs), never as HTML.

import { useId, useReducer, type ReactNode } from 'react';
import type { BoardTicket, SubTask } from '@/lib/tickets/types';
import { Inline } from './ArtifactSheet';

/** The four ways a sub task is drawn; any unknown status word is drawn as `todo`. */
export type SubTaskTone = 'done' | 'progress' | 'promoted' | 'todo';

const PROMOTED = 'promoted to';
const PARALLEL = /^parallel:\s*/;

/** How a sub task's status is drawn. */
export function subTaskTone(status: string): SubTaskTone {
  if (status === 'done') return 'done';
  if (status === 'in progress') return 'progress';
  if (status === PROMOTED || status.startsWith(`${PROMOTED} `)) return 'promoted';
  return 'todo';
}

/** A sub task is settled when it is done or was promoted to its own ticket. */
export function isSettledSubTask(status: string): boolean {
  const tone = subTaskTone(status);
  return tone === 'done' || tone === 'promoted';
}

/** The ticket key a promoted status names, or '' when it names none. */
export function promotedTarget(status: string): string {
  return subTaskTone(status) === 'promoted' ? status.slice(PROMOTED.length).trim() : '';
}

/** Background class of a progress segment, coloured as its sub task's marker. */
export const SEGMENT_CLASS: Record<SubTaskTone, string> = {
  done: 'bg-success',
  progress: 'bg-info',
  promoted: 'bg-primary',
  todo: 'bg-base-300',
};

/** A note split into its parallel tag and the text shown; whitespace only is no note. */
export function readNote(notes: string | undefined): { parallel: boolean; text: string } {
  const trimmed = (notes ?? '').trim();
  const parallel = PARALLEL.test(trimmed);
  return { parallel, text: parallel ? trimmed.replace(PARALLEL, '').trim() : trimmed };
}

/** The note on one line with its backticks removed. */
export function notePreview(text: string): string {
  return text.replace(/`/g, '').replace(/\s+/g, ' ').trim();
}

// Rows opened in this page, keyed by ticket key and sub task ID. It lives as long as
// the page does: never in the URL or history, and kept when the sheet switches tickets.
const expandedRows = new Set<string>();

function rowKey(ticketKey: string, id: string): string {
  return `${ticketKey}\u0000${id}`;
}

const NO_IDS = new Set<string>();
const noop = () => {};

function defaultRenderNote(text: string): ReactNode {
  return <Inline text={text} known={NO_IDS} onGo={noop} />;
}

const CHECK = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12l5 5L20 7" />
  </svg>
);

const ARROW = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17L17 7M8 7h9v9" />
  </svg>
);

function Marker({ tone, status }: { tone: SubTaskTone; status: string }) {
  const base = 'inline-flex size-5 flex-none items-center justify-center rounded-full';
  switch (tone) {
    case 'done':
      return (
        <span role="img" aria-label="done" data-tone={tone} className={`${base} bg-success text-success-content`}>
          {CHECK}
        </span>
      );
    case 'progress':
      return (
        <span role="img" aria-label="in progress" data-tone={tone} className={`${base} border-2 border-info`}>
          <span className="size-2 rounded-full bg-info" />
        </span>
      );
    case 'promoted':
      return (
        <span role="img" aria-label="promoted" data-tone={tone} className={`${base} border-2 border-primary text-primary`}>
          {ARROW}
        </span>
      );
    default:
      return (
        <span
          role="img"
          aria-label={status.trim() || 'todo'}
          data-tone={tone}
          className={`${base} border-2 border-base-content/35`}
        />
      );
  }
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-chevron={open ? 'open' : 'closed'}
      className={`flex-none opacity-60 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

interface SubTaskTimelineProps {
  /** The ticket the sub tasks belong to; open rows are kept per ticket. */
  ticketKey: string;
  subTasks: SubTask[];
  /** The board ticket a key names, or undefined when it is not on the board. */
  resolveTicket: (key: string) => BoardTicket | undefined;
  /** Open a ticket in the same sheet. */
  onOpenTicket: (key: string) => void;
  /** Draws a note's text; defaults to bold and inline code with no links. */
  renderNote?: (text: string) => ReactNode;
}

export function SubTaskTimeline({
  ticketKey,
  subTasks,
  resolveTicket,
  onOpenTicket,
  renderNote = defaultRenderNote,
}: SubTaskTimelineProps) {
  const headingId = useId();
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  if (subTasks.length === 0) return null;

  const tones = subTasks.map((s) => subTaskTone(s.status));
  const settled = tones.filter((t) => t === 'done' || t === 'promoted').length;

  const toggle = (id: string) => {
    const key = rowKey(ticketKey, id);
    if (expandedRows.has(key)) expandedRows.delete(key);
    else expandedRows.add(key);
    rerender();
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h3 id={headingId} className="m-0 text-sm font-semibold">
          Sub tasks
        </h3>
        <span aria-hidden="true" data-segments="" className="flex max-w-56 flex-[1_1_120px] gap-[3px]">
          {tones.map((tone, i) => (
            <span key={i} data-tone={tone} className={`h-1.5 flex-1 rounded-full ${SEGMENT_CLASS[tone]}`} />
          ))}
        </span>
        <span className="text-[12.5px] opacity-60">
          {settled} of {subTasks.length} settled
        </span>
      </div>

      <ol className="m-0 flex list-none flex-col p-0">
        {subTasks.map((sub, i) => {
          const tone = tones[i];
          const last = i === subTasks.length - 1;
          const isSettled = tone === 'done' || tone === 'promoted';
          const note = readNote(sub.notes);
          const hasNote = note.text !== '';
          const open = hasNote && expandedRows.has(rowKey(ticketKey, sub.id));
          const target = promotedTarget(sub.status);
          const targetTicket = target ? resolveTicket(target) : undefined;

          const face = (
            <>
              <span className="flex-none font-mono text-xs opacity-60">{sub.id}</span>
              <span className={`min-w-0 flex-1 font-medium break-words ${isSettled ? 'opacity-60' : ''}`}>
                {sub.subTask}
              </span>
              {note.parallel ? (
                <span className="flex-none rounded-full border border-dashed border-base-content/35 px-[7px] py-px text-[11px] font-medium opacity-70">
                  parallel
                </span>
              ) : null}
              {tone === 'progress' ? (
                <span className="flex-none text-[11.5px] font-semibold text-info">in progress</span>
              ) : null}
              {hasNote ? <Chevron open={open} /> : null}
            </>
          );
          const faceClass = 'flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-[5px] text-left';

          return (
            <li key={sub.id || i} data-sub-task={sub.id} className="flex gap-2.5">
              <div className="flex w-5 flex-none flex-col items-center pt-1.5">
                <Marker tone={tone} status={sub.status} />
                {last ? null : (
                  <span
                    aria-hidden="true"
                    data-rail={isSettled ? 'settled' : 'open'}
                    className={`mt-[3px] min-h-2.5 w-0.5 flex-1 ${isSettled ? 'bg-success' : 'bg-base-300'}`}
                  />
                )}
              </div>

              <div className={`min-w-0 flex-1 ${last ? '' : 'pb-2.5'}`}>
                <div
                  data-row={tone}
                  className={`flex items-center gap-1.5 rounded-lg ${tone === 'progress' ? 'bg-info/10' : ''}`}
                >
                  {hasNote ? (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggle(sub.id)}
                      className={`${faceClass} cursor-pointer hover:bg-base-content/5`}
                    >
                      {face}
                    </button>
                  ) : (
                    <div className={faceClass}>{face}</div>
                  )}
                  {tone === 'promoted' && target ? (
                    targetTicket ? (
                      <button
                        type="button"
                        onClick={() => onOpenTicket(targetTicket.key)}
                        title={`Open ${targetTicket.key}`}
                        className="mr-1.5 inline-flex flex-none cursor-pointer items-center gap-[5px] rounded-md border border-base-300 bg-base-100 px-1.5 py-0.5 font-mono text-[11.5px] font-medium hover:border-base-content/30"
                      >
                        <span className="font-sans opacity-60">promoted to</span>
                        <span className="kd-status kd-dot-only" data-status={targetTicket.status} />
                        {targetTicket.key}
                      </button>
                    ) : (
                      <span className="mr-1.5 flex-none text-[11.5px] opacity-60">
                        promoted to <span className="font-mono">{target}</span>
                      </span>
                    )
                  ) : null}
                </div>

                {hasNote && !open ? (
                  <div data-preview="" className="truncate py-0 pr-2 pl-11 text-[12.5px] opacity-60">
                    {notePreview(note.text)}
                  </div>
                ) : null}
                {open ? (
                  <div
                    data-note=""
                    className="mt-1 mb-0.5 ml-11 rounded-lg bg-base-content/5 px-3 py-2 text-[13px] leading-relaxed break-words whitespace-pre-line"
                  >
                    {renderNote(note.text)}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
