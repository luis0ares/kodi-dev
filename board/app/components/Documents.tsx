'use client';

// Documents — every planning of a project as a tree: the HLD at the root and, under
// each document, what derives from it (HLD → PRD → FDD → ADR), following the links
// the documents carry. Each line shows the type, the status as a colored dot and the
// open questions when there are any, and opens the document whole when clicked. An
// HLD folds its tree away. Read-only: a status changes through the kodi CLI, never here.
//
// All strings render as text nodes; nothing here builds markup or styles from data.

import { useState } from 'react';
import type { DocumentNode, DocumentsModel, Planning } from '@/lib/tickets/types';

type Open = (id: string) => void;

const STATUSES = ['draft', 'review', 'approved', 'deprecated'];

/** A status as a colored dot, its name read out and shown on hover. */
export function StatusDot({ status }: { status: string }) {
  return (
    <span className="kd-status kd-dot-only" data-status={status} title={status || 'no status'}>
      <span className="sr-only">{status || 'no status'}</span>
    </span>
  );
}

function OpenQuestions({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="badge badge-xs badge-warning badge-soft" title="Open questions">
      {count} open
    </span>
  );
}

function Line({ node, onOpen }: { node: DocumentNode; onOpen: Open }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(node.id)}
      aria-label={`Open ${node.id} ${node.name}`}
      className="flex w-full cursor-pointer items-center gap-3 rounded-field border-l border-base-300 px-2 py-1.5 text-left hover:bg-base-200"
    >
      <span className="min-w-16 font-mono text-xs opacity-60">{node.id}</span>
      <span className="min-w-0 flex-1 truncate">{node.name}</span>
      {node.alsoFrom.length > 0 && (
        <span className="hidden text-xs opacity-50 sm:inline">also from {node.alsoFrom.join(', ')}</span>
      )}
      <span className="text-xs opacity-50">{node.type}</span>
      <OpenQuestions count={node.openQuestions} />
      <StatusDot status={node.status} />
    </button>
  );
}

function Branch({ node, onOpen }: { node: DocumentNode; onOpen: Open }) {
  return (
    <li>
      <Line node={node} onOpen={onOpen} />
      {node.children.length > 0 && (
        <ul className="ml-5">
          {node.children.map((child) => (
            <Branch key={child.id} node={child} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** How many documents a tree holds, its root left out. */
function sizeOf(node: DocumentNode): number {
  return node.children.reduce((n, c) => n + 1 + sizeOf(c), 0);
}

function PlanningTree({ hld, onOpen }: { hld: Planning; onOpen: Open }) {
  const headingId = `planning-${hld.id}`;
  const [open, setOpen] = useState(true);
  const size = sizeOf(hld);
  const folds = hld.children.length > 0;
  return (
    <section aria-labelledby={headingId} className="border-b border-base-300 last:border-b-0">
      <div className="flex items-center gap-2 px-3 py-2 hover:bg-base-200">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          disabled={!folds}
          aria-expanded={folds ? open : undefined}
          aria-label={`${open ? 'Fold' : 'Unfold'} ${hld.id}`}
          className="w-4 shrink-0 cursor-pointer text-center text-xs opacity-60 disabled:invisible"
        >
          {open ? '▾' : '▸'}
        </button>
        <button
          id={headingId}
          type="button"
          onClick={() => onOpen(hld.id)}
          aria-label={`Open ${hld.id} ${hld.name}`}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
        >
          <span className="font-mono text-xs opacity-60">{hld.id}</span>
          <span className="truncate font-semibold">{hld.name}</span>
          <span className="text-xs opacity-50">{hld.type}</span>
          <OpenQuestions count={hld.openQuestions} />
          <StatusDot status={hld.status} />
        </button>
        <span className="shrink-0 text-xs opacity-60">
          {size > 0 ? `${size} document${size === 1 ? '' : 's'}` : 'Nothing derives from it yet'}
        </span>
        <span className="w-20 shrink-0 text-right text-xs opacity-60">
          {hld.tickets} ticket{hld.tickets === 1 ? '' : 's'}
        </span>
      </div>
      {folds && open && (
        <ul className="pb-2 pl-11 pr-3">
          {hld.children.map((child) => (
            <Branch key={child.id} node={child} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Documents({ model, onOpen }: { model: DocumentsModel; onOpen: Open }) {
  const total = model.hlds.reduce((n, h) => n + 1 + sizeOf(h), 0);
  return (
    <main className="flex w-full max-w-6xl flex-col gap-3 px-6 py-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Documents</h1>
        <span className="text-sm opacity-60">
          {model.hlds.length} HLD{model.hlds.length === 1 ? '' : 's'} · {total} document
          {total === 1 ? '' : 's'}
        </span>
        <span className="flex-1" />
        <span className="flex flex-wrap gap-3" aria-hidden="true">
          {STATUSES.map((s) => (
            <span key={s} className="kd-status" data-status={s}>
              {s}
            </span>
          ))}
        </span>
      </div>
      {model.hlds.length === 0 ? (
        <p className="rounded-box border border-dashed border-base-300 p-6 text-center text-sm opacity-60">
          No HLD yet
        </p>
      ) : (
        <div className="overflow-hidden rounded-box border border-base-300 bg-base-100">
          {model.hlds.map((hld) => (
            <PlanningTree key={hld.id} hld={hld} onOpen={onOpen} />
          ))}
        </div>
      )}
    </main>
  );
}
