'use client';

// TicketSheet — one ticket whole, in a sheet over 80% of the page. Under the title: a
// red banner while a dependency on the board is not Done, then a small table of the
// front matter keys shown nowhere else. A main column draws what and why, the sub
// tasks, the acceptance criteria, the scope and the technical notes; a side panel,
// sticky while the main column scrolls, draws who approved it, the documents it comes
// from, the tickets it waits for and those waiting on it, and where it is tracked.
// A document the ticket cites is a pill that opens it in a sheet over this one; a
// ticket on the board is a chip that opens it here. The sheet's place in the browser
// history is kept by the page; this component only draws and follows links.
//
// Read-only. Every string renders as a text node; only bold, inline code, pills and
// chips are drawn. Whatever has no value is not drawn at all.

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { BoardTicket, CitedDocument } from '@/lib/tickets/types';
import { IdLink, Inline, TicketChip, type TicketLinks } from './ArtifactSheet';
import { StatusDot } from './Documents';
import { SUB_TASK_BADGE, blockingDependencies, hasText, requirementLead, safeHttpUrl } from './ui';
import type { SheetHistory } from './useArtifactHistory';

/** How many acceptance criteria show before "Show all". */
const CRITERIA_SHOWN = 8;
/** How long Copy link shows what happened. */
const COPY_FEEDBACK_MS = 1600;

/** What the Sub tasks section is given to draw a ticket's sub tasks. */
export interface SubTasksSlotProps {
  ticket: BoardTicket;
  /** A line of the ticket's text, with its pills and chips. */
  renderText: (text: string) => ReactNode;
  /** A ticket key: a chip when the ticket is on the board, plain text otherwise. */
  renderTicket: (key: string) => ReactNode;
}

interface TicketSheetProps {
  ticket: BoardTicket;
  /** Every ticket on the board, in column order, then card order. */
  tickets: BoardTicket[];
  /** The ticket sheet's place in the browser history. */
  nav: SheetHistory;
  /** Opens a document in the sheet over this one. */
  onOpenDocument: (id: string) => void;
  /** A sheet is open over this one: Escape is its to handle. */
  covered: boolean;
  /** The ticket left the board while it was open: its last known content is shown. */
  gone: boolean;
  /** Draws the Sub tasks section. */
  SubTasks?: ComponentType<SubTasksSlotProps>;
}

const LINK = 'cursor-pointer rounded-md px-1.5 py-1 -mx-1.5 text-left hover:bg-base-200';

export function TicketSheet({
  ticket,
  tickets,
  nav,
  onOpenDocument,
  covered,
  gone,
  SubTasks = SubTaskList,
}: TicketSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const byKey = useMemo(() => new Map(tickets.map((t) => [t.key, t])), [tickets]);
  const cited = useMemo(() => new Map(ticket.cited.map((c) => [c.id, c])), [ticket.cited]);
  const known = useMemo(() => new Set(cited.keys()), [cited]);
  const links: TicketLinks = useMemo(
    () => ({ find: (key) => byKey.get(key), open: nav.go }),
    [byKey, nav.go],
  );

  const blockers = blockingDependencies(ticket.dependsOn, (key) => byKey.get(key));
  const neededBy = tickets.filter((t) => t.dependsOn.includes(ticket.key));

  // What this view of the ticket has seen: the status it opened with and every
  // dependency that blocked it. Another ticket starts a new view.
  const [view, setView] = useState(() => ({
    key: ticket.key,
    status: ticket.status,
    blocked: blockers.map((b) => b.key),
  }));
  if (view.key !== ticket.key) {
    setView({ key: ticket.key, status: ticket.status, blocked: blockers.map((b) => b.key) });
  } else if (blockers.some((b) => !view.blocked.includes(b.key))) {
    setView({
      ...view,
      blocked: [
        ...view.blocked,
        ...blockers.map((b) => b.key).filter((k) => !view.blocked.includes(k)),
      ],
    });
  }
  const was = view.key === ticket.key && view.status !== ticket.status ? view.status : null;
  const unblocked =
    blockers.length === 0 ? view.blocked.filter((key) => byKey.get(key)?.status === 'Done') : [];

  const [showAllFor, setShowAllFor] = useState<string | null>(null);
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus moves into the sheet when it opens, and back to what opened it when it closes.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  // The page under the sheet does not scroll while it is open.
  useEffect(() => {
    const { style } = document.documentElement;
    const before = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = before;
    };
  }, []);

  // Another ticket is read from its top.
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 });
  }, [ticket.key]);

  const { close } = nav;
  useEffect(() => {
    if (covered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [covered, close]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  const copyLink = () => {
    const settle = (state: 'copied' | 'failed') => {
      setCopy(state);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopy('idle'), COPY_FEEDBACK_MS);
    };
    const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (!clipboard?.writeText) {
      settle('failed');
      return;
    }
    clipboard.writeText(window.location.href).then(
      () => settle('copied'),
      () => settle('failed'),
    );
  };

  const text = (t: string) => (
    <Inline text={t} known={known} onGo={onOpenDocument} tickets={links} />
  );
  const ticketRef = (key: string) => {
    const target = byKey.get(key);
    return target ? (
      <TicketChip ticket={target} onOpen={nav.go} />
    ) : (
      <span className="font-mono text-[0.92em]">{key}</span>
    );
  };

  const showAll = showAllFor === ticket.key;
  const criteria =
    showAll || ticket.acceptanceCriteria.length <= CRITERIA_SHOWN
      ? ticket.acceptanceCriteria
      : ticket.acceptanceCriteria.slice(0, CRITERIA_SHOWN);
  const frontMatter: Array<[string, string]> = [];
  for (const [key, value] of [
    ['slug', ticket.slug],
    ['author', ticket.author],
    ['created', ticket.created],
  ] as const) {
    if (hasText(value)) frontMatter.push([key, value]);
  }

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={covered ? undefined : close}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="ticket-sheet-title"
        className="fixed top-0 right-0 bottom-0 z-50 flex w-[80%] min-w-80 flex-col border-l border-base-300 bg-base-100 shadow-2xl max-sm:w-full max-sm:min-w-0"
      >
        <header className="flex flex-wrap items-center gap-1 border-b border-base-300 px-3 py-2">
          <button
            type="button"
            className="btn btn-square btn-ghost btn-sm"
            onClick={nav.back}
            disabled={!nav.canBack}
            aria-label="Back"
            title="Back"
          >
            ←
          </button>
          <button
            type="button"
            className="btn btn-square btn-ghost btn-sm max-sm:hidden"
            onClick={nav.forward}
            disabled={!nav.canForward}
            aria-label="Forward"
            title="Forward"
          >
            →
          </button>
          <span className="mx-1.5 text-xs opacity-60">
            {nav.at + 1} / {nav.history.length}
          </span>
          <nav
            aria-label="Ticket trail"
            className="flex flex-wrap items-center gap-1 max-sm:hidden"
          >
            {nav.history.map((key, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="text-xs opacity-40">›</span>}
                <button
                  type="button"
                  onClick={() => nav.jump(i)}
                  aria-current={i === nav.at ? 'page' : undefined}
                  className={`rounded px-1.5 py-0.5 font-mono text-xs ${i === nav.at ? 'bg-neutral text-neutral-content' : 'opacity-60 hover:opacity-100'}`}
                >
                  {key}
                </button>
              </span>
            ))}
          </nav>
          <button
            type="button"
            onClick={copyLink}
            className="btn btn-outline btn-sm ml-auto border-base-300 font-normal"
          >
            <LinkIcon />
            {copy === 'copied' ? 'Link copied' : copy === 'failed' ? 'Copy failed' : 'Copy link'}
          </button>
          <button
            ref={closeRef}
            type="button"
            className="btn btn-square btn-ghost btn-sm"
            onClick={close}
            aria-label="Close"
            title="Close (Esc)"
          >
            ✕
          </button>
        </header>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain px-8 pt-6 pb-12 max-sm:px-4"
        >
          <div className="flex max-w-[1120px] flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm opacity-70">{ticket.key}</span>
              <span className="kd-status" data-status={ticket.status}>
                {ticket.status}
              </span>
              {was !== null && <span className="text-xs opacity-60">was {was}</span>}
            </div>
            <h2 id="ticket-sheet-title" className="text-2xl font-semibold break-words">
              {ticket.name}
            </h2>
            {gone && (
              <div role="note" className="alert alert-soft alert-warning py-2 text-sm">
                {ticket.key} is no longer on this board.
              </div>
            )}
            {blockers.length > 0 ? (
              <div
                role="note"
                className="flex flex-wrap items-center gap-2 rounded-lg border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
              >
                <LockIcon />
                <strong className="font-semibold">Blocked</strong>
                <span>— waiting on</span>
                {blockers.map((b) => (
                  <TicketChip key={b.key} ticket={b} onOpen={nav.go} withStatus />
                ))}
              </div>
            ) : (
              unblocked.length > 0 && (
                <div
                  role="note"
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-success/40 bg-success/10 px-3 py-2 text-sm text-success"
                >
                  <CheckIcon />
                  <span>
                    Unblocked — <span className="font-mono">{unblocked.join(', ')}</span>{' '}
                    {unblocked.length === 1 ? 'is' : 'are'} Done
                  </span>
                </div>
              )
            )}
          </div>

          {frontMatter.length > 0 && (
            <section
              aria-label="Front matter"
              className="mt-4 max-w-[1120px] overflow-hidden rounded-box border border-base-300"
            >
              <dl className="grid grid-cols-[minmax(8rem,11rem)_minmax(0,1fr)] text-sm">
                {frontMatter.map(([key, value], i) => (
                  <div key={key} className="contents">
                    <dt
                      className={`px-3 py-2 font-mono text-xs opacity-70 ${i > 0 ? 'border-t border-base-300' : ''}`}
                    >
                      {key}
                    </dt>
                    <dd
                      className={`px-3 py-1.5 break-words ${i > 0 ? 'border-t border-base-300' : ''}`}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <div className="mt-6 flex max-w-[1120px] flex-wrap items-start gap-8">
            <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-7 text-sm">
              {(hasText(ticket.what) || hasText(ticket.why)) && (
                <section
                  aria-label="What and why"
                  className="grid grid-cols-[52px_minmax(0,1fr)] gap-x-3 gap-y-2 leading-relaxed"
                >
                  {hasText(ticket.what) && (
                    <>
                      <span className="pt-0.5 text-[11px] font-semibold tracking-wide uppercase opacity-60">
                        What
                      </span>
                      <p className="break-words">{text(ticket.what)}</p>
                    </>
                  )}
                  {hasText(ticket.why) && (
                    <>
                      <span className="pt-0.5 text-[11px] font-semibold tracking-wide uppercase opacity-60">
                        Why
                      </span>
                      <p className="break-words opacity-75">{text(ticket.why)}</p>
                    </>
                  )}
                </section>
              )}

              {ticket.subTasks.length > 0 && (
                <SubTasks ticket={ticket} renderText={text} renderTicket={ticketRef} />
              )}

              {ticket.acceptanceCriteria.length > 0 && (
                <section aria-labelledby="ticket-sheet-criteria" className="flex flex-col gap-2.5">
                  <h3 id="ticket-sheet-criteria" className="font-semibold">
                    Acceptance criteria{' '}
                    <span className="font-medium opacity-60">
                      {ticket.acceptanceCriteria.length}
                    </span>
                  </h3>
                  <ol className="flex flex-col rounded-box border border-base-300">
                    {criteria.map((criterion, i) => (
                      <li
                        key={i}
                        className={`grid grid-cols-[24px_minmax(0,1fr)] gap-2.5 px-3 py-2.5 leading-relaxed ${i > 0 ? 'border-t border-base-300' : ''}`}
                      >
                        <span className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-md bg-base-200 font-mono text-[11.5px] opacity-70">
                          {i + 1}
                        </span>
                        <span className="break-words">
                          <Criterion
                            text={criterion}
                            known={known}
                            onGo={onOpenDocument}
                            render={text}
                          />
                        </span>
                      </li>
                    ))}
                  </ol>
                  {criteria.length < ticket.acceptanceCriteria.length && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm self-start font-normal"
                      onClick={() => setShowAllFor(ticket.key)}
                    >
                      Show all {ticket.acceptanceCriteria.length} criteria
                    </button>
                  )}
                </section>
              )}

              {(ticket.inScope.length > 0 || ticket.outOfScope.length > 0) && (
                <div className="flex flex-wrap gap-4">
                  {ticket.inScope.length > 0 && (
                    <section className="flex min-w-0 flex-[1_1_260px] flex-col gap-2">
                      <h3 className="font-semibold">In scope</h3>
                      <ul className="flex flex-col gap-1.5 leading-normal">
                        {ticket.inScope.map((item, i) => (
                          <li key={i} className="flex gap-2 break-words">
                            <CheckIcon className="mt-1 text-success" />
                            <span className="min-w-0">{text(item)}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {ticket.outOfScope.length > 0 && (
                    <section className="flex min-w-0 flex-[1_1_260px] flex-col gap-2">
                      <h3 className="font-semibold">Out of scope</h3>
                      <ul className="flex flex-col gap-1.5 leading-normal opacity-70">
                        {ticket.outOfScope.map((item, i) => (
                          <li key={i} className="flex gap-2 break-words">
                            <span aria-hidden="true">–</span>
                            <span className="min-w-0">{text(item)}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}

              {ticket.technicalNotes.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="font-semibold">Technical notes</h3>
                  <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed">
                    {ticket.technicalNotes.map((note, i) => (
                      <li key={i} className="break-words">
                        {text(note)}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <SidePanel
              ticket={ticket}
              cited={cited}
              byKey={byKey}
              neededBy={neededBy}
              onOpenDocument={onOpenDocument}
              onOpenTicket={nav.go}
            />
          </div>
        </div>
      </aside>
    </>
  );
}

/** An acceptance criterion; a requirement reference leading it is drawn as its own pill. */
function Criterion({
  text,
  known,
  onGo,
  render,
}: {
  text: string;
  known: Set<string>;
  onGo: (id: string) => void;
  render: (text: string) => ReactNode;
}) {
  const lead = requirementLead(text);
  if (!lead) return <>{render(text)}</>;
  const label = (
    <>
      {lead.doc}
      <span className="opacity-70">·{lead.requirement}</span>
    </>
  );
  return (
    <>
      {known.has(lead.doc) ? (
        <IdLink id={lead.doc} label={label} onGo={onGo} />
      ) : (
        <span className="font-mono text-[0.92em]">{label}</span>
      )}{' '}
      {render(lead.rest)}
    </>
  );
}

/** The sub tasks as a flat list, until the timeline draws them. */
function SubTaskList({ ticket, renderText }: SubTasksSlotProps) {
  return (
    <section aria-labelledby="ticket-sheet-subtasks" className="flex flex-col gap-2">
      <h3 id="ticket-sheet-subtasks" className="font-semibold">
        Sub tasks
      </h3>
      <ul className="flex flex-col gap-1">
        {ticket.subTasks.map((sub) => (
          <li key={sub.id} className="flex flex-wrap items-baseline gap-2 break-words">
            <span className="font-mono text-xs opacity-70">{sub.id}</span>
            <span>{sub.subTask}</span>
            <span className={`badge badge-sm ${SUB_TASK_BADGE[sub.status] ?? 'badge-ghost'}`}>
              {sub.status}
            </span>
            {hasText(sub.notes) && (
              <span className="w-full pl-12 text-xs opacity-70">{renderText(sub.notes)}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold tracking-wide uppercase opacity-60">{label}</span>
      {children}
    </div>
  );
}

/** One document row: the whole row opens it when the ticket cites it; plain ID otherwise. */
function DocumentRow({
  id,
  cited,
  onOpen,
}: {
  id: string;
  cited: Map<string, CitedDocument>;
  onOpen: (id: string) => void;
}) {
  const doc = cited.get(id);
  if (!doc) return <span className="font-mono text-xs">{id}</span>;
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      title={`Open ${id}`}
      className={`flex items-center gap-2 ${LINK}`}
    >
      <span className="badge badge-sm badge-outline badge-info shrink-0 font-mono">{id}</span>
      <span className="min-w-0 flex-1 truncate text-xs">{doc.name}</span>
      <StatusDot status={doc.status} />
    </button>
  );
}

function SidePanel({
  ticket,
  cited,
  byKey,
  neededBy,
  onOpenDocument,
  onOpenTicket,
}: {
  ticket: BoardTicket;
  cited: Map<string, CitedDocument>;
  byKey: Map<string, BoardTicket>;
  neededBy: BoardTicket[];
  onOpenDocument: (id: string) => void;
  onOpenTicket: (key: string) => void;
}) {
  const href = safeHttpUrl(ticket.pr);
  const docs = (ids: string[]) =>
    ids.map((id) => <DocumentRow key={id} id={id} cited={cited} onOpen={onOpenDocument} />);
  const groups: ReactNode[] = [];

  if (hasText(ticket.approvedBy) || hasText(ticket.approvedAt)) {
    groups.push(
      <Group key="approver" label="Approver">
        {hasText(ticket.approvedBy) && (
          <span className="text-xs break-words">{ticket.approvedBy}</span>
        )}
        {hasText(ticket.approvedAt) && (
          <span className="text-xs opacity-70">{ticket.approvedAt}</span>
        )}
      </Group>,
    );
  }
  if (ticket.hld)
    groups.push(
      <Group key="planning" label="Planning">
        {docs([ticket.hld])}
      </Group>,
    );
  if (ticket.dependsOn.length > 0) {
    groups.push(
      <Group key="depends" label="Depends on">
        {ticket.dependsOn.map((key) => {
          const dep = byKey.get(key);
          if (!dep) {
            return (
              <span key={key} className="font-mono text-xs">
                {key}
              </span>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => onOpenTicket(key)}
              className={`flex items-center gap-2 ${LINK}`}
            >
              <span className="kd-status kd-dot-only" data-status={dep.status} aria-hidden="true" />
              <span className="shrink-0 font-mono text-xs">{key}</span>
              <span className="min-w-0 flex-1 truncate text-xs">{dep.name}</span>
              <span
                className={`shrink-0 text-[11.5px] font-medium ${dep.status === 'Done' ? 'text-success' : 'text-error'}`}
              >
                {dep.status}
              </span>
            </button>
          );
        })}
      </Group>,
    );
  }
  if (neededBy.length > 0) {
    groups.push(
      <Group key="needed" label="Needed by">
        {neededBy.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => onOpenTicket(t.key)}
            className={`flex items-center gap-2 ${LINK}`}
          >
            <StatusDot status={t.status} />
            <span className="shrink-0 font-mono text-xs">{t.key}</span>
            <span className="min-w-0 flex-1 truncate text-xs">{t.name}</span>
          </button>
        ))}
      </Group>,
    );
  }
  if (ticket.derivedFrom.length > 0) {
    groups.push(
      <Group key="derived" label="Derived from">
        {docs(ticket.derivedFrom)}
      </Group>,
    );
  }
  if (ticket.relatedAdrs.length > 0) {
    groups.push(
      <Group key="adrs" label="Related ADRs">
        {docs(ticket.relatedAdrs)}
      </Group>,
    );
  }
  if (href !== null) {
    groups.push(
      <Group key="pr" label="Pull request">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="link link-hover text-xs break-all"
        >
          {href}
        </a>
      </Group>,
    );
  } else if (hasText(ticket.pr)) {
    groups.push(
      <Group key="pr" label="Pull request">
        <span className="text-xs break-words">{ticket.pr}</span>
      </Group>,
    );
  }
  if (ticket.workItem !== undefined) {
    groups.push(
      <Group key="work-item" label="Work item">
        <span className="text-xs">{ticket.workItem}</span>
      </Group>,
    );
  }
  if (hasText(ticket.iteration)) {
    groups.push(
      <Group key="iteration" label="Iteration">
        <span className="text-xs break-words">{ticket.iteration}</span>
      </Group>,
    );
  }

  if (groups.length === 0) return null;
  return (
    <aside
      aria-label="Ticket details"
      className="flex max-h-[calc(100vh-8rem)] min-w-0 max-w-80 flex-[1_1_260px] flex-col gap-4 self-start overflow-y-auto overscroll-contain rounded-xl border border-base-300 bg-base-200 p-4 sm:sticky sm:top-4 max-sm:order-first max-sm:max-h-none max-sm:max-w-none max-sm:basis-full max-sm:overflow-visible"
    >
      {groups}
    </aside>
  );
}

const ICON = {
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

function LinkIcon() {
  return (
    <svg {...ICON} strokeWidth={2}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg {...ICON} strokeWidth={2.4}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg {...ICON} strokeWidth={2.6} className={`shrink-0 ${className ?? ''}`}>
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
