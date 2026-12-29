// Documents — every planning of a project as a tree: the HLD at the root and, under
// each document, what derives from it (HLD → PRD → FDD → ADR), following the links
// the documents carry. Each line shows the type, the status and the open questions.
// Read-only: a status changes through the kodi CLI, never here.
//
// All strings render as text nodes; nothing here builds markup or styles from data.

import type { DocumentNode, DocumentsModel, Planning } from '@/lib/tickets/types';
import { DOCUMENT_BADGE } from './ui';

function Line({ node, root }: { node: DocumentNode; root: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1">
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
    </div>
  );
}

function Branch({ node }: { node: DocumentNode }) {
  return (
    <li>
      <Line node={node} root={false} />
      {node.children.length > 0 && (
        <ul className="ml-3 border-l border-base-300 pl-4">
          {node.children.map((child) => (
            <Branch key={child.id} node={child} />
          ))}
        </ul>
      )}
    </li>
  );
}

function PlanningTree({ hld }: { hld: Planning }) {
  const headingId = `planning-${hld.id}`;
  return (
    <section aria-labelledby={headingId} className="rounded-box bg-base-200 p-4">
      <div id={headingId} className="flex flex-wrap items-baseline justify-between gap-2">
        <Line node={hld} root />
        <span className="text-xs opacity-70">
          {hld.tickets} ticket{hld.tickets === 1 ? '' : 's'}
        </span>
      </div>
      {hld.children.length === 0 ? (
        <p className="text-sm text-base-content/60">Nothing derives from it yet</p>
      ) : (
        <ul className="ml-1 border-l border-base-300 pl-4">
          {hld.children.map((child) => (
            <Branch key={child.id} node={child} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Documents({ model }: { model: DocumentsModel }) {
  return (
    <main className="flex flex-col gap-3 p-3">
      <h1 className="sr-only">Documents</h1>
      {model.hlds.length === 0 ? (
        <p className="p-3 text-sm text-base-content/60">No HLD yet</p>
      ) : (
        model.hlds.map((hld) => <PlanningTree key={hld.id} hld={hld} />)
      )}
    </main>
  );
}
