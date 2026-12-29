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
  type BoardModel,
  type BoardTicket,
  type DocumentNode,
  type DocumentsModel,
  type Planning,
  type SubTask,
  type TicketStatus,
} from './tickets/types';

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
    status: text(r.status),
    ...(notes ? { notes } : {}),
  };
}

function toTicket(raw: unknown, status: TicketStatus): BoardTicket | null {
  const r = record(raw);
  const key = text(r.key);
  if (!key) return null;
  const hld = text(r.hld);
  const pr = text(r.pr);
  const iteration = text(r.iteration);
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

/** Ask the kodi server for one piece of a project's data. */
async function ask(project: string, what: 'board' | 'documents'): Promise<unknown> {
  const base = serverUrl();
  if (base === null) throw new Error('the board was started without its kodi server');
  const res = await fetch(`${base}/__kodi/projects/${encodeURIComponent(project)}/${what}.json`, {
    cache: 'no-store',
  });
  const body: unknown = await res.json();
  if (!res.ok) throw new Error(text(record(body).error) || `the kodi server answered ${res.status}`);
  return body;
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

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
