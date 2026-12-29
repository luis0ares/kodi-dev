import { loadBoardConfig, type ProviderName } from './config.js';
import { resolveProvider } from './providers/index.js';
import type { SubTaskState, TicketView } from './providers/types.js';
import {
  listOf,
  loadIndex,
  nameOf,
  statusOf,
  typeOf,
  type SpecArtifact,
} from './spec/artifacts.js';
import { chainOf } from './spec/chain.js';
import { hldRoot } from './spec/store.js';
import { TICKET_STATUSES, type TicketStatus } from './templates/ticket.js';

/**
 * What the board shows of a project, as the kodi server hands it over: the tickets
 * by status, and the documents of each planning. The board is a page that draws
 * these; it reads no artifact itself.
 */
export interface BoardTicket {
  key: string;
  name: string;
  status: TicketStatus;
  hld?: string;
  dependsOn: string[];
  derivedFrom: string[];
  relatedAdrs: string[];
  what: string;
  why: string;
  inScope: string[];
  outOfScope: string[];
  acceptanceCriteria: string[];
  subTasks: Array<{ id: string; subTask: string; status: string; notes?: string }>;
  technicalNotes: string[];
  pr?: string;
  workItem?: number;
  iteration?: string;
}

export interface BoardModel {
  provider: ProviderName;
  columns: Array<{ status: TicketStatus; tickets: BoardTicket[] }>;
  /** Why the statuses could not be read from the remote board, when they could not. */
  error?: string;
}

/** One document in the tree of a planning, with what derives from it beneath it. */
export interface DocumentNode {
  id: string;
  kind: string;
  type: string;
  name: string;
  status: string;
  openQuestions: number;
  /** The artifacts it derives from besides the one it sits under. */
  alsoFrom: string[];
  children: DocumentNode[];
}

export interface DocumentsModel {
  hlds: Array<DocumentNode & { tickets: number }>;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** A sub task's status as one word or phrase: `done`, or `promoted to TASK-0002`. */
function subTaskLabel(state: SubTaskState): string {
  return typeof state === 'string' ? state : `promoted to ${state.promotedTo}`;
}

function toBoardTicket(t: TicketView): BoardTicket {
  return {
    key: t.key,
    name: t.name,
    status: t.status,
    ...(t.hld ? { hld: t.hld } : {}),
    dependsOn: t.dependsOn,
    derivedFrom: strings(t.frontMatter.derived_from),
    relatedAdrs: strings(t.frontMatter.related_adrs),
    what: text(field(t.sections.description, 'what')),
    why: text(field(t.sections.description, 'why')),
    inScope: strings(field(t.sections.scope, 'inScope')),
    outOfScope: strings(field(t.sections.scope, 'outOfScope')),
    acceptanceCriteria: strings(t.sections.acceptanceCriteria),
    subTasks: t.subTasks.map((s) => ({
      id: s.id,
      subTask: s.subTask,
      status: subTaskLabel(s.status),
      ...(s.notes ? { notes: s.notes } : {}),
    })),
    technicalNotes: strings(t.sections.technicalNotes),
    ...(t.pr ? { pr: t.pr } : {}),
    ...(t.workItem ? { workItem: t.workItem } : {}),
    ...(t.iteration ? { iteration: t.iteration } : {}),
  };
}

/**
 * The tickets of the project at `root`, one column per status. With a remote board
 * the statuses come from it; when it cannot be reached, the tickets are still shown,
 * as their files describe them, with the reason.
 */
export async function boardModel(root: string): Promise<BoardModel> {
  const provider = loadBoardConfig(root).provider;
  const tickets = resolveProvider(root);
  let views: TicketView[];
  let error: string | undefined;
  try {
    views = await tickets.listViews({ includeDone: true, allIterations: true });
  } catch (e) {
    views = tickets.fileViews();
    error = e instanceof Error ? e.message : String(e);
  }
  return {
    provider,
    columns: TICKET_STATUSES.map((status) => ({
      status,
      tickets: views.filter((t) => t.status === status).map(toBoardTicket),
    })),
    ...(error ? { error } : {}),
  };
}

/**
 * The documents of the project at `root`: each HLD, and under it what derives from
 * it, each artifact beneath the first one it derives from.
 */
export function documentsModel(root: string): DocumentsModel {
  const index = loadIndex(hldRoot(root));
  const node = (
    a: SpecArtifact,
    parent: string | undefined,
    chain: SpecArtifact[],
  ): DocumentNode => ({
    id: a.id,
    kind: a.kind,
    type: typeOf(a),
    name: nameOf(a),
    status: statusOf(a),
    openQuestions:
      typeof a.frontMatter.open_questions === 'number' ? a.frontMatter.open_questions : 0,
    alsoFrom: listOf(a, 'derived_from').filter((id) => id !== parent),
    children: chain
      .filter((c) => listOf(c, 'derived_from')[0] === a.id)
      .map((c) => node(c, a.id, chain)),
  });
  return {
    hlds: index.all
      .filter((a) => a.kind === 'hld')
      .map((hld) => {
        const chain = chainOf(index, hld);
        const inChain = new Set([hld.id, ...chain.map((c) => c.id)]);
        // An artifact whose first origin lies outside this planning hangs from the HLD.
        const orphans = chain.filter((c) => !inChain.has(listOf(c, 'derived_from')[0] ?? ''));
        const tree = node(hld, undefined, chain);
        return {
          ...tree,
          children: [...tree.children, ...orphans.map((c) => node(c, hld.id, chain))],
          tickets: index.all.filter((a) => a.kind === 'ticket' && a.hldFolder === hld.hldFolder)
            .length,
        };
      }),
  };
}
