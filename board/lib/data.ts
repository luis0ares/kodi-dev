// Loads what a board page shows from the kodi server that owns this board
// (`KODI_SERVER_URL`). The server knows how to read tickets and documents, and where
// a ticket stands on a remote board; the board only draws.
//
// Everything that comes back is rebuilt field by field: nothing is spread into a
// model, so only the fields the types name ever reach a client component. A server
// that cannot be reached, or an answer that is not the expected shape, gives an
// empty model with the reason, never an exception.

import { serverUrl } from './projects';
import {
  TICKET_STATUSES,
  type ArtifactBlock,
  type ArtifactResult,
  type ArtifactView,
  type ShellModel,
  type BoardModel,
  type BoardTicket,
  type CitedDocument,
  type DocumentNode,
  type DocumentsModel,
  type Planning,
  type SubTask,
  type TicketStatus,
} from './tickets/types';

const ID_RE = /^(?:HLD|PRD|FDD|ADR)-\d{4}$/;

/** A tree deeper than this is cut: derivation chains are a handful of levels. */
const MAX_DEPTH = 12;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const texts = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const record = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

export function emptyBoard(error?: string): BoardModel {
  return {
    columns: TICKET_STATUSES.map((status) => ({ status, tickets: [] })),
    ...(error ? { error } : {}),
  };
}

function toSubTask(raw: unknown): SubTask {
  const r = record(raw);
  const notes = text(r.notes);
  return {
    id: text(r.id),
    subTask: text(r.subTask),
    dependsOn: texts(r.dependsOn).filter((id) => id.trim() !== ''),
    status: text(r.status),
    ...(notes ? { notes } : {}),
  };
}

/**
 * The cited documents of an answer. An entry is dropped when its ID is not a document
 * ID, when its name or status is not a string (an empty string is kept), or when its
 * ID repeats one already taken.
 */
function toCited(raw: unknown): CitedDocument[] {
  const cited: CitedDocument[] = [];
  for (const entry of list(raw)) {
    const r = record(entry);
    const id = text(r.id);
    if (!ID_RE.test(id) || typeof r.name !== 'string' || typeof r.status !== 'string') continue;
    if (cited.some((c) => c.id === id)) continue;
    cited.push({ id, name: r.name, status: r.status });
  }
  return cited;
}

function toTicket(raw: unknown, status: TicketStatus): BoardTicket | null {
  const r = record(raw);
  const key = text(r.key);
  if (!key) return null;
  const hld = text(r.hld);
  const pr = text(r.pr);
  const iteration = text(r.iteration);
  const approvedBy = text(r.approvedBy);
  const approvedAt = text(r.approvedAt);
  const slug = text(r.slug);
  const author = text(r.author);
  const created = text(r.created);
  return {
    key,
    name: text(r.name) || key,
    status,
    ...(hld ? { hld } : {}),
    dependsOn: texts(r.dependsOn),
    derivedFrom: texts(r.derivedFrom),
    relatedAdrs: texts(r.relatedAdrs),
    what: text(r.what),
    why: text(r.why),
    inScope: texts(r.inScope),
    outOfScope: texts(r.outOfScope),
    acceptanceCriteria: texts(r.acceptanceCriteria),
    subTasks: list(r.subTasks).map(toSubTask),
    technicalNotes: texts(r.technicalNotes),
    ...(pr ? { pr } : {}),
    ...(typeof r.workItem === 'number' ? { workItem: r.workItem } : {}),
    ...(iteration ? { iteration } : {}),
    ...(approvedBy ? { approvedBy } : {}),
    ...(approvedAt ? { approvedAt } : {}),
    cited: toCited(r.cited),
    ...(slug ? { slug } : {}),
    ...(author ? { author } : {}),
    ...(created ? { created } : {}),
  };
}

/** The board model of a server answer; a column the answer lacks is empty. */
export function toBoardModel(raw: unknown): BoardModel {
  const r = record(raw);
  const columns = list(r.columns).map(record);
  const error = text(r.error);
  return {
    columns: TICKET_STATUSES.map((status) => ({
      status,
      tickets: list(columns.find((c) => c.status === status)?.tickets)
        .map((t) => toTicket(t, status))
        .filter((t): t is BoardTicket => t !== null),
    })),
    ...(error ? { error } : {}),
  };
}

function toNode(raw: unknown, depth: number): DocumentNode | null {
  const r = record(raw);
  const id = text(r.id);
  if (!id) return null;
  return {
    id,
    kind: text(r.kind),
    type: text(r.type),
    name: text(r.name) || id,
    status: text(r.status),
    openQuestions: typeof r.openQuestions === 'number' ? r.openQuestions : 0,
    alsoFrom: texts(r.alsoFrom),
    children:
      depth >= MAX_DEPTH
        ? []
        : list(r.children)
            .map((c) => toNode(c, depth + 1))
            .filter((c): c is DocumentNode => c !== null),
  };
}

export function toDocumentsModel(raw: unknown): DocumentsModel {
  const r = record(raw);
  const error = text(r.error);
  return {
    hlds: list(r.hlds)
      .map((h): Planning | null => {
        const node = toNode(h, 0);
        const tickets = record(h).tickets;
        return node ? { ...node, tickets: typeof tickets === 'number' ? tickets : 0 } : null;
      })
      .filter((h): h is Planning => h !== null),
    ...(error ? { error } : {}),
  };
}

/** A document body is cut at this many blocks, and a table at this many rows. */
const MAX_BLOCKS = 2000;
const MAX_ROWS = 500;

function toBlock(raw: unknown): ArtifactBlock | null {
  const r = record(raw);
  switch (r.type) {
    case 'heading':
      return {
        type: 'heading',
        level: typeof r.level === 'number' ? r.level : 3,
        text: text(r.text),
      };
    case 'table':
      // One string per cell, so a column never shifts.
      return {
        type: 'table',
        header: list(r.header).map(text),
        rows: list(r.rows)
          .slice(0, MAX_ROWS)
          .map((row) => list(row).map(text)),
      };
    case 'bullets':
    case 'ordered':
      return { type: r.type, items: texts(r.items) };
    case 'code':
      return { type: 'code', lang: text(r.lang), code: text(r.code) };
    case 'text':
      return { type: 'text', text: text(r.text) };
    default:
      return null;
  }
}

/** One document of a server answer, rebuilt field by field; null when it names none. */
export function toArtifactView(raw: unknown): ArtifactView | null {
  const r = record(raw);
  const id = text(r.id);
  if (!ID_RE.test(id)) return null;
  const known = texts(r.known).filter((k) => ID_RE.test(k));
  return {
    id,
    kind: text(r.kind),
    type: text(r.type),
    name: text(r.name) || id,
    status: text(r.status),
    openQuestions: typeof r.openQuestions === 'number' ? r.openQuestions : 0,
    frontMatter: list(r.frontMatter).map((line) => {
      const l = record(line);
      return {
        key: text(l.key),
        values: list(l.values).map((v) => {
          const value = record(v);
          const linked = text(value.id);
          return {
            text: text(value.text),
            ...(ID_RE.test(linked) && known.includes(linked) ? { id: linked } : {}),
          };
        }),
      };
    }),
    sections: list(r.sections).map((section) => {
      const sec = record(section);
      return {
        heading: text(sec.heading),
        blocks: list(sec.blocks)
          .slice(0, MAX_BLOCKS)
          .map(toBlock)
          .filter((b): b is ArtifactBlock => b !== null),
      };
    }),
    known,
  };
}

/** Ask the kodi server for one piece of a project's data. */
async function ask(project: string, what: string): Promise<unknown> {
  const base = serverUrl();
  if (base === null) throw new Error('the board was started without its kodi server');
  const res = await fetch(`${base}/__kodi/projects/${encodeURIComponent(project)}/${what}.json`, {
    cache: 'no-store',
  });
  const body: unknown = await res.json();
  if (!res.ok)
    throw new Error(text(record(body).error) || `the kodi server answered ${res.status}`);
  return body;
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

const count = (v: unknown): number => (typeof v === 'number' && v >= 0 ? Math.floor(v) : 0);

/** The sidebar's projects from a server answer, rebuilt field by field. */
export function toShellModel(raw: unknown): ShellModel {
  const r = record(raw);
  return {
    projects: list(r.projects)
      .map((p) => {
        const x = record(p);
        return {
          slug: text(x.slug),
          artifacts: count(x.artifacts),
          tickets: count(x.tickets),
          documents: count(x.documents),
        };
      })
      .filter((p) => p.slug !== ''),
    address: text(r.address),
  };
}

/** Every project and what it holds; no projects when the server cannot say. */
export async function loadShell(): Promise<ShellModel> {
  try {
    const base = serverUrl();
    if (base === null) throw new Error('the board was started without its kodi server');
    const res = await fetch(`${base}/__kodi/projects.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`the kodi server answered ${res.status}`);
    return toShellModel(await res.json());
  } catch {
    return { projects: [], address: '' };
  }
}

export async function loadBoard(project: string): Promise<BoardModel> {
  try {
    return toBoardModel(await ask(project, 'board'));
  } catch (e) {
    return emptyBoard(reason(e));
  }
}

export async function loadDocuments(project: string): Promise<DocumentsModel> {
  try {
    return toDocumentsModel(await ask(project, 'documents'));
  } catch (e) {
    return { hlds: [], error: reason(e) };
  }
}

/**
 * Adds to each correction of a document its own status, which tells a correction in
 * force from one waiting for approval. One that cannot be read carries none.
 */
async function withCorrectionStatuses(
  project: string,
  artifact: ArtifactView,
): Promise<ArtifactView> {
  const frontMatter = await Promise.all(
    artifact.frontMatter.map(async (line) => {
      if (line.key !== 'amended_by') return line;
      const values = await Promise.all(
        line.values.map(async (value) => {
          if (!value.id) return value;
          try {
            const status = toArtifactView(await ask(project, `documents/${value.id}`))?.status;
            return status ? { ...value, status } : value;
          } catch {
            return value;
          }
        }),
      );
      return { ...line, values };
    }),
  );
  return { ...artifact, frontMatter };
}

export async function loadArtifact(project: string, id: string): Promise<ArtifactResult> {
  if (!ID_RE.test(id)) return { error: `"${id}" is not a document ID` };
  try {
    const artifact = toArtifactView(await ask(project, `documents/${id}`));
    if (!artifact) return { error: `${id} could not be read` };
    return { artifact: await withCorrectionStatuses(project, artifact) };
  } catch (e) {
    return { error: reason(e) };
  }
}
