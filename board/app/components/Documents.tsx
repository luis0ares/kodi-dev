// Documents — every planning of a project as a tree: the HLD at the root and, under
// each document, what derives from it (HLD → PRD → FDD → ADR), following the links
// the documents carry. Each line shows the type, the status and the open questions,
// and opens the document whole when clicked. Read-only: a status changes through the
// kodi CLI, never here.
//
// All strings render as text nodes; nothing here builds markup or styles from data.

import type { DocumentNode, DocumentsModel, Planning } from '@/lib/tickets/types';
import { DOCUMENT_BADGE } from './ui';

type Open = (id: string) => void;

function Line({ node, root, onOpen }: { node: DocumentNode; root: boolean; onOpen: Open }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(node.id)}
      aria-label={`Open ${node.id} ${node.name}`}
      className={`flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 rounded-field px-2 py-1 text-left hover:bg-base-300 ${root ? 'min-w-0 flex-1' : 'w-full'}`}
    >
      <span className="font-mono text-xs opacity-70">{node.id}</span>
      <span className={`break-words ${root ? 'text-base font-semibold' : 'font-medium'}`}>
        {node.name}
      </span>
      <span className="text-xs opacity-70">{node.type}</span>
      <span className={`badge badge-sm ${DOCUMENT_BADGE[node.status] ?? 'badge-ghost'}`}>
        {node.status || 'no status'}
      </span>
      <span
        className={`badge badge-sm ${node.openQuestions > 0 ? 'badge-warning' : 'badge-ghost'}`}
        title="Open questions"
      >
        OQ {node.openQuestions}
      </span>
      {node.alsoFrom.length > 0 && (
        <span className="text-xs opacity-70">also from {node.alsoFrom.join(', ')}</span>
      )}
    </button>
  );
}

function Branch({ node, onOpen }: { node: DocumentNode; onOpen: Open }) {
  return (
    <li>
      <Line node={node} root={false} onOpen={onOpen} />
      {node.children.length > 0 && (
        <ul className="ml-3 border-l border-base-300 pl-4">
          {node.children.map((child) => (
            <Branch key={child.id} node={child} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </li>
  );
}

function PlanningTree({ hld, onOpen }: { hld: Planning; onOpen: Open }) {
  const headingId = `planning-${hld.id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-box bg-base-200 p-4">
      <div id={headingId} className="flex items-baseline justify-between gap-2">
        <Line node={hld} root onOpen={onOpen} />
        <span className="shrink-0 text-xs opacity-70">
          {hld.tickets} ticket{hld.tickets === 1 ? '' : 's'}
        </span>
      </div>
      {hld.children.length === 0 ? (
        <p className="text-sm text-base-content/60">Nothing derives from it yet</p>
      ) : (
        <ul className="ml-1 border-l border-base-300 pl-4">
          {hld.children.map((child) => (
            <Branch key={child.id} node={child} onOpen={onOpen} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Documents({ model, onOpen }: { model: DocumentsModel; onOpen: Open }) {
  return (
    <main className="flex flex-col gap-3 p-3">
      <h1 className="sr-only">Documents</h1>
      {model.hlds.length === 0 ? (
        <p className="p-3 text-sm text-base-content/60">No HLD yet</p>
      ) : (
        model.hlds.map((hld) => <PlanningTree key={hld.id} hld={hld} onOpen={onOpen} />)
      )}
    </main>
  );
}
