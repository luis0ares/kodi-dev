'use client';

// TicketModal — the one detail dialog of the board. Shows a ticket whole: what and
// why, its scope, what it depends on, the documents it comes from, its acceptance
// criteria, its sub tasks with where each stands, its technical notes, and who
// approved it and when. A dependency that is on the board is a link into that
// ticket; Back walks the trail.
//
// Read-only. A section whose value is absent is omitted. All strings render as text
// nodes, and a pull request is a link only when it is an http(s) URL.

import { useEffect, useRef } from 'react';
import type { BoardTicket } from '@/lib/tickets/types';
import { SUB_TASK_BADGE, hasText, safeHttpUrl } from './ui';

interface TicketModalProps {
  ticket: BoardTicket;
  /** True when there is a ticket to return to (we drilled in via a dependency). */
  canGoBack: boolean;
  /** Pop the navigation stack — return to the ticket we came from. */
  onBack: () => void;
  onClose: () => void;
  /** Resolve a dependency KEY to a real ticket, or undefined when it is unknown. */
  resolveDependency: (key: string) => BoardTicket | undefined;
  /** Navigate INTO a dependency ticket (pushes onto the stack). */
  onOpenDependency: (ticket: BoardTicket) => void;
}

export function TicketModal({
  ticket,
  canGoBack,
  onBack,
  onClose,
  resolveDependency,
  onOpenDependency,
}: TicketModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `modal-title-${ticket.key}`;

  // The page under the dialog does not scroll while it is open.
  useEffect(() => {
    const { style } = document.documentElement;
    const before = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = before;
    };
  }, []);

  // Open on mount, close on unmount. Feature-detect showModal so a runtime without
  // the native modal API (jsdom) still reveals the dialog via the `open` attribute.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
      } catch {
        dialog.open = true;
      }
    } else {
      dialog.open = true;
    }
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) {
        try {
          dialog.close();
        } catch {
          dialog.open = false;
        }
      } else {
        dialog.open = false;
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal modal-bottom sm:modal-middle"
      aria-labelledby={titleId}
      // ESC / native close both settle back into the Board's selection state.
      onClose={onClose}
      onCancel={onClose}
    >
      <div className="modal-box max-w-2xl overscroll-contain border border-base-300 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="btn btn-sm btn-circle btn-ghost absolute top-2 right-2"
        >
          ✕
        </button>

        {/* Present only when we drilled in via a dependency — walks the stack back. */}
        {canGoBack && (
          <button type="button" onClick={onBack} className="btn btn-ghost btn-xs mb-2 -ml-1">
            ← Back
          </button>
        )}

        <header className="flex flex-col gap-2 pr-8">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-xs break-words opacity-70">{ticket.key}</span>
            <span className="kd-status" data-status={ticket.status}>
              {ticket.status}
            </span>
          </div>
          <h2 id={titleId} className="text-lg font-semibold break-words">
            {ticket.name}
          </h2>
        </header>

        <TicketDetails
          ticket={ticket}
          resolveDependency={resolveDependency}
          onOpenDependency={onOpenDependency}
        />
      </div>

      {/* Clicking outside the box closes the modal (daisyUI backdrop pattern). */}
      <button type="button" onClick={onClose} aria-label="Close" className="modal-backdrop">
        close
      </button>
    </dialog>
  );
}

/** A titled bullet list; nothing at all when the list is empty. */
function Listed({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 font-semibold">{title}</h3>
      <ul className="list-inside list-disc break-words">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

/** The detail rows. Each section is omitted entirely when its value is absent. */
function TicketDetails({
  ticket,
  resolveDependency,
  onOpenDependency,
}: {
  ticket: BoardTicket;
  resolveDependency: (key: string) => BoardTicket | undefined;
  onOpenDependency: (ticket: BoardTicket) => void;
}) {
  const href = safeHttpUrl(ticket.pr);

  return (
    <div className="mt-4 flex flex-col gap-3 text-sm">
      {(hasText(ticket.what) || hasText(ticket.why)) && (
        <section>
          {hasText(ticket.what) && <p className="break-words">{ticket.what}</p>}
          {hasText(ticket.why) && (
            <p className="break-words text-base-content/80">{ticket.why}</p>
          )}
        </section>
      )}

      {(ticket.hld || ticket.workItem !== undefined || hasText(ticket.iteration)) && (
        <p className="flex flex-wrap gap-1">
          {ticket.hld && <span className="badge badge-sm badge-ghost">{ticket.hld}</span>}
          {ticket.workItem !== undefined && (
            <span className="badge badge-sm badge-ghost">work item {ticket.workItem}</span>
          )}
          {hasText(ticket.iteration) && (
            <span className="badge badge-sm badge-ghost">{ticket.iteration}</span>
          )}
        </p>
      )}

      {ticket.dependsOn.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold">Depends on</h3>
          <ul className="list-inside list-disc break-words">
            {ticket.dependsOn.map((dep) => {
              const target = resolveDependency(dep);
              return (
                <li key={dep}>
                  {target ? (
                    <button
                      type="button"
                      onClick={() => onOpenDependency(target)}
                      className="link link-primary break-words"
                    >
                      {dep}
                    </button>
                  ) : (
                    dep
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Listed title="Derived from" items={ticket.derivedFrom} />
      <Listed title="Related ADRs" items={ticket.relatedAdrs} />
      <Listed title="In scope" items={ticket.inScope} />
      <Listed title="Out of scope" items={ticket.outOfScope} />
      <Listed title="Acceptance criteria" items={ticket.acceptanceCriteria} />

      {ticket.subTasks.length > 0 && (
        <section>
          <h3 className="mb-1 font-semibold">Sub tasks</h3>
          <ul className="flex flex-col gap-1">
            {ticket.subTasks.map((sub) => (
              <li key={sub.id} className="flex flex-wrap items-baseline gap-2 break-words">
                <span className="font-mono text-xs opacity-70">{sub.id}</span>
                <span>{sub.subTask}</span>
                <span className={`badge badge-sm ${SUB_TASK_BADGE[sub.status] ?? 'badge-ghost'}`}>
                  {sub.status}
                </span>
                {hasText(sub.notes) && (
                  <span className="w-full pl-12 text-xs text-base-content/70">{sub.notes}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Listed title="Technical notes" items={ticket.technicalNotes} />

      {(hasText(ticket.approvedBy) || hasText(ticket.approvedAt)) && (
        <section>
          <h3 className="mb-1 font-semibold">Approved by</h3>
          <p className="break-words">
            {hasText(ticket.approvedBy) && <span>{ticket.approvedBy}</span>}
            {hasText(ticket.approvedBy) && hasText(ticket.approvedAt) && ' · '}
            {hasText(ticket.approvedAt) && (
              <span className="text-base-content/70">{ticket.approvedAt}</span>
            )}
          </p>
        </section>
      )}

      {href !== null ? (
        <p>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="link link-primary break-words"
          >
            {href}
          </a>
        </p>
      ) : (
        hasText(ticket.pr) && <p className="break-words">PR {ticket.pr}</p>
      )}
    </div>
  );
}
