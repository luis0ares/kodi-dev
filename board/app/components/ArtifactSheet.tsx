'use client';

// ArtifactSheet — one document whole, in a sheet over 80% of the page. Its front
// matter is a table where every value that names another document is a link; the body
// is drawn section by section, and an ID it names is a link too. A link replaces the
// sheet's document. Each document shown is an entry in the browser's history, so the
// sheet's Back and Forward and the browser's own walk the same list; the trail lists
// it. Esc closes. Drawn over the ticket sheet, it is narrower and led by "Back to" that
// ticket.
//
// Read-only. Every string renders as a text node: the body's Markdown is read into
// blocks on the server, and only bold, inline code and IDs are drawn here. A ```mermaid
// block is drawn as its diagram.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getArtifact } from '@/app/actions/board';
import type { ArtifactBlock, ArtifactResult, ArtifactView } from '@/lib/tickets/types';
import { MermaidDiagram } from './MermaidDiagram';
import type { ArtifactHistory } from './useArtifactHistory';

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`|\b(?:HLD|PRD|FDD|ADR)-\d{4}(?:#[A-Za-z0-9-]+)?\b)/g;
const INLINE_TICKET_RE =
  /(\*\*[^*]+\*\*|`[^`]+`|\b(?:HLD|PRD|FDD|ADR)-\d{4}(?:#[A-Za-z0-9-]+)?\b|\bTASK-\d{4}\b)/g;

/** A document ID drawn as a link pill. */
export function IdLink({
  id,
  label,
  onGo,
}: {
  id: string;
  label?: ReactNode;
  onGo: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onGo(id)}
      title={`Open ${id}`}
      className="badge badge-sm badge-outline badge-info cursor-pointer font-mono hover:bg-info/15"
    >
      {label ?? id}
    </button>
  );
}

/**
 * A ticket on the board, as a chip with its status dot; opens that ticket. The status
 * is also in its tooltip and its name, so it is never told by colour alone.
 */
export function TicketChip({
  ticket,
  onOpen,
  withStatus = false,
  prefix,
}: {
  ticket: { key: string; status: string };
  onOpen: (key: string) => void;
  /** Writes the status beside the dot; it is always part of the chip's name. */
  withStatus?: boolean;
  /** Words drawn before the dot, and leading the chip's name. */
  prefix?: string;
}) {
  const name = `${ticket.key} ${ticket.status}`;
  return (
    <button
      type="button"
      onClick={() => onOpen(ticket.key)}
      title={`Open ${ticket.key} · ${ticket.status}`}
      aria-label={prefix ? `${prefix} ${name}` : name}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-base-300 bg-base-100 px-1.5 py-0.5 align-baseline font-mono text-[11.5px] leading-tight text-base-content hover:border-base-content/40"
    >
      {prefix && <span className="font-sans opacity-60">{prefix}</span>}
      <span className="kd-status kd-dot-only" data-status={ticket.status} aria-hidden="true" />
      {ticket.key}
      {withStatus && <span className="font-sans opacity-70">{ticket.status}</span>}
    </button>
  );
}

/** What the ticket sheet lets its text link: the tickets on the board. */
export interface TicketLinks {
  find: (key: string) => { key: string; status: string } | undefined;
  open: (key: string) => void;
}

/**
 * A line of text: bold, inline code, and IDs of the project as links. Ticket keys are
 * chips only when `tickets` is given; then an ID that links nowhere is drawn in
 * monospace.
 */
export function Inline({
  text,
  known,
  onGo,
  tickets,
}: {
  text: string;
  known: Set<string>;
  onGo: (id: string) => void;
  tickets?: TicketLinks;
}) {
  const parts: ReactNode[] = [];
  let last = 0;
  const plain = (at: number, token: string) =>
    tickets ? (
      <span key={at} className="font-mono text-[0.92em]">
        {token}
      </span>
    ) : (
      token
    );
  for (const m of text.matchAll(tickets ? INLINE_TICKET_RE : INLINE_RE)) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    const token = m[0];
    if (token.startsWith('**')) parts.push(<strong key={at}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith('`')) {
      parts.push(
        <code key={at} className="rounded bg-base-200 px-1 font-mono text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (tickets && token.startsWith('TASK-')) {
      const ticket = tickets.find(token);
      parts.push(
        ticket ? <TicketChip key={at} ticket={ticket} onOpen={tickets.open} /> : plain(at, token),
      );
    } else {
      const id = token.split('#')[0];
      parts.push(
        known.has(id) ? <IdLink key={at} id={id} label={token} onGo={onGo} /> : plain(at, token),
      );
    }
    last = at + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function Block({
  block,
  known,
  onGo,
}: {
  block: ArtifactBlock;
  known: Set<string>;
  onGo: (id: string) => void;
}) {
  const inline = (t: string) => <Inline text={t} known={known} onGo={onGo} />;
  switch (block.type) {
    case 'heading':
      return <h4 className="mt-2 font-semibold">{inline(block.text)}</h4>;
    case 'text':
      return (
        <p className="whitespace-pre-line break-words leading-relaxed">{inline(block.text)}</p>
      );
    case 'bullets':
    case 'ordered': {
      const items = block.items.map((item, i) => (
        <li key={i} className="break-words">
          {inline(item)}
        </li>
      ));
      return block.type === 'bullets' ? (
        <ul className="list-disc pl-5 leading-relaxed">{items}</ul>
      ) : (
        <ol className="list-decimal pl-5 leading-relaxed">{items}</ol>
      );
    }
    case 'table':
      return (
        <div className="overflow-x-auto rounded-box border border-base-300">
          <table className="table table-sm">
            <thead>
              <tr>
                {block.header.map((h, i) => (
                  <th key={i}>{inline(h)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((c, i) => (
                    <td key={i} className="break-words">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'code':
      if (block.lang.trim().toLowerCase() === 'mermaid')
        return <MermaidDiagram code={block.code} />;
      return (
        <pre className="overflow-x-auto rounded-box bg-base-200 p-3 font-mono text-xs">
          <code>{block.code}</code>
        </pre>
      );
  }
}

function Document({ artifact, onGo }: { artifact: ArtifactView; onGo: (id: string) => void }) {
  const known = new Set(artifact.known);
  const replacedBy = artifact.frontMatter.find((l) => l.key === 'superseded_by')?.values[0];
  return (
    <article className="flex max-w-4xl flex-col gap-5">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm opacity-70">{artifact.id}</span>
          <span className="kd-status" data-status={artifact.status}>
            {artifact.status || 'no status'}
          </span>
          <span className="text-xs opacity-70">
            {artifact.kind.toUpperCase()} · {artifact.type}
          </span>
        </div>
        <h2 id="artifact-sheet-title" className="text-2xl font-semibold break-words">
          {artifact.name}
        </h2>
        {replacedBy?.id && (
          <div
            role="note"
            className={`alert alert-soft ${artifact.status === 'deprecated' ? 'alert-error' : 'alert-warning'} py-2 text-sm`}
          >
            <span>
              {artifact.status === 'deprecated'
                ? 'Deprecated: replaced by'
                : 'Will be replaced, once it is approved, by'}
            </span>
            <IdLink id={replacedBy.id} onGo={onGo} />
          </div>
        )}
      </div>

      <section
        aria-label="Front matter"
        className="overflow-hidden rounded-box border border-base-300"
      >
        <h3 className="border-b border-base-300 bg-base-200 px-3 py-2 text-xs font-semibold tracking-wide uppercase opacity-70">
          Front matter
        </h3>
        <dl className="grid grid-cols-[minmax(8rem,11rem)_minmax(0,1fr)] text-sm">
          {artifact.frontMatter.map((line) => (
            <div key={line.key} className="contents">
              <dt className="border-b border-base-200 px-3 py-2 font-mono text-xs opacity-70">
                {line.key}
              </dt>
              <dd className="flex flex-wrap items-center gap-1.5 border-b border-base-200 px-3 py-1.5 break-words">
                {line.values.length === 0 ? (
                  <span className="opacity-40">{line.key === 'superseded_by' ? '—' : '[]'}</span>
                ) : (
                  line.values.map((v, i) =>
                    v.id ? <IdLink key={i} id={v.id} onGo={onGo} /> : <span key={i}>{v.text}</span>,
                  )
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {artifact.sections.map((section, i) => (
        <section key={i} className="flex flex-col gap-2 text-sm">
          <h3 className="mt-2 text-lg font-semibold">{section.heading}</h3>
          {section.blocks.map((block, b) => (
            <Block key={b} block={block} known={known} onGo={onGo} />
          ))}
        </section>
      ))}
    </article>
  );
}

export function ArtifactSheet({
  project,
  nav,
  version,
  over,
}: {
  project: string;
  nav: ArtifactHistory;
  /** Changes whenever the project's documents change: the document shown is read again. */
  version: unknown;
  /** The ticket key of the sheet this one is drawn over, if any: a narrower sheet led by "Back to" it. */
  over?: string;
}) {
  const { current } = nav;
  const [result, setResult] = useState<{ id: string; result: ArtifactResult } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);

  // Read the document shown; a late answer for another one is dropped.
  useEffect(() => {
    if (!current) return;
    let live = true;
    void getArtifact(project, current)
      .then((r) => {
        if (live) setResult({ id: current, result: r });
      })
      .catch((e: unknown) => {
        if (live)
          setResult({ id: current, result: { error: e instanceof Error ? e.message : String(e) } });
      });
    return () => {
      live = false;
    };
  }, [project, current, version]);

  // Focus moves into the sheet when it opens, and back to what opened it when it closes.
  const isOpen = current !== null;
  useEffect(() => {
    if (!isOpen) return;
    openerRef.current = document.activeElement;
    closeRef.current?.focus();
    return () => {
      if (openerRef.current instanceof HTMLElement) openerRef.current.focus();
    };
  }, [isOpen]);

  // The page under the sheet does not scroll while it is open.
  useEffect(() => {
    if (!isOpen) return;
    const { style } = document.documentElement;
    const before = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = before;
    };
  }, [isOpen]);

  const { close } = nav;
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, close]);

  if (!current) return null;
  const shown = result?.id === current ? result.result : null;

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/40 ${over ? 'z-[60]' : 'z-40'}`}
        onClick={nav.close}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="artifact-sheet-title"
        className={`fixed top-0 right-0 bottom-0 flex flex-col border-l border-base-300 bg-base-100 shadow-2xl ${
          over ? 'z-[70] w-[70%] min-w-[300px] max-sm:w-full' : 'z-50 w-[80%] min-w-80'
        }`}
      >
        {over ? (
          <header className="flex items-center gap-2 border-b border-base-300 px-3 py-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm gap-1.5 font-normal opacity-80"
              onClick={nav.close}
            >
              <span aria-hidden="true">←</span>
              Back to <span className="font-mono">{over}</span>
            </button>
            <button
              ref={closeRef}
              type="button"
              className="btn btn-square btn-ghost btn-sm ml-auto"
              onClick={nav.close}
              aria-label="Close document"
              title="Close (Esc)"
            >
              ✕
            </button>
          </header>
        ) : (
          <header className="flex flex-wrap items-center gap-2 border-b border-base-300 px-4 py-2">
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
              className="btn btn-square btn-ghost btn-sm"
              onClick={nav.forward}
              disabled={!nav.canForward}
              aria-label="Forward"
              title="Forward"
            >
              →
            </button>
            <span className="text-xs opacity-60">
              {nav.at + 1} / {nav.history.length}
            </span>
            <nav aria-label="History" className="ml-2 flex flex-wrap items-center gap-1">
              {nav.history.map((id, i) => (
                <span key={i} className="flex items-center gap-1">
                  {i > 0 && <span className="text-xs opacity-40">›</span>}
                  <button
                    type="button"
                    onClick={() => nav.jump(i)}
                    aria-current={i === nav.at ? 'page' : undefined}
                    className={`rounded px-1.5 py-0.5 font-mono text-xs ${i === nav.at ? 'bg-neutral text-neutral-content' : 'opacity-60 hover:opacity-100'}`}
                  >
                    {id}
                  </button>
                </span>
              ))}
            </nav>
            <button
              ref={closeRef}
              type="button"
              className="btn btn-square btn-ghost btn-sm ml-auto"
              onClick={nav.close}
              aria-label="Close"
              title="Close (Esc)"
            >
              ✕
            </button>
          </header>
        )}
        <div className="flex-1 overflow-y-auto overscroll-contain px-8 py-6">
          {shown === null ? (
            <div role="status" className="flex max-w-4xl flex-col gap-3">
              <span className="sr-only">Loading {current}</span>
              <div className="skeleton h-6 w-40" />
              <div className="skeleton h-9 w-2/3" />
              <div className="skeleton h-48 w-full" />
            </div>
          ) : 'error' in shown ? (
            <div role="alert" className="alert alert-warning text-sm">
              <h2 id="artifact-sheet-title" className="font-mono">
                {current}
              </h2>
              <span className="break-words">{shown.error}</span>
            </div>
          ) : (
            <Document artifact={shown.artifact} onGo={nav.go} />
          )}
        </div>
      </aside>
    </>
  );
}
