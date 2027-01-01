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
  type SpecIndex,
} from './spec/artifacts.js';
import { chainOf } from './spec/chain.js';
import { hldRoot, parseId } from './spec/store.js';
import { readBlocks, splitFrontMatter, type Block } from './templates/markdown.js';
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
  subTasks: Array<{
    id: string;
    subTask: string;
    /** The sub tasks it depends on, in the order of the table. */
    dependsOn: string[];
    status: string;
    notes?: string;
  }>;
  technicalNotes: string[];
  pr?: string;
  workItem?: number;
  iteration?: string;
  /** Who moved a local ticket to Done, as `Full Name <email>`. */
  approvedBy?: string;
  /** When a local ticket was moved to Done. */
  approvedAt?: string;
  /** The documents the ticket names that the project holds, once each, without their bodies. */
  cited: CitedDocument[];
  slug?: string;
  author?: string;
  created?: string;
}

/** A document a ticket names, as much of it as the board shows beside the ticket. */
export interface CitedDocument {
  id: string;
  name: string;
  status: string;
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

const SUB_TASK_ID = /^ST-\d{2,}$/;
const DOCUMENT_ID = /\b(?:HLD|PRD|FDD|ADR)-\d{4}\b/g;

/**
 * The documents a ticket names, in its HLD, its origins, its ADRs and its text, in
 * that order and once each; an ID the project does not hold is left out.
 */
function citedDocuments(ticket: Omit<BoardTicket, 'cited'>, index: SpecIndex): CitedDocument[] {
  const body = [
    ticket.what,
    ticket.why,
    ...ticket.inScope,
    ...ticket.outOfScope,
    ...ticket.acceptanceCriteria,
    ...ticket.technicalNotes,
    ...ticket.subTasks.map((s) => s.notes ?? ''),
  ].join('\n');
  const ids = [
    ...(ticket.hld ? [ticket.hld] : []),
    ...ticket.derivedFrom,
    ...ticket.relatedAdrs,
    ...(body.match(DOCUMENT_ID) ?? []),
  ];
  const cited: CitedDocument[] = [];
  for (const id of new Set(ids)) {
    const a = index.get(id);
    if (!a || a.kind === 'ticket' || a.id !== id) continue;
    cited.push({ id: a.id, name: nameOf(a), status: statusOf(a) });
  }
  return cited;
}

function toBoardTicket(
  t: TicketView,
  provider: ProviderName,
  index: SpecIndex | null,
): BoardTicket {
  // Only a local ticket carries its approver; one on a remote board shows none.
  const approvedBy = provider === 'local' ? text(t.frontMatter.approved_by) : '';
  const approvedAt = provider === 'local' ? text(t.frontMatter.approved_at) : '';
  const slug = text(t.frontMatter.slug);
  const author = text(t.frontMatter.author);
  const created = text(t.frontMatter.created);
  const ticket: Omit<BoardTicket, 'cited'> = {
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
      dependsOn: s.dependsOn.filter((id) => SUB_TASK_ID.test(id)),
      status: subTaskLabel(s.status),
      ...(s.notes ? { notes: s.notes } : {}),
    })),
    technicalNotes: strings(t.sections.technicalNotes),
    ...(t.pr ? { pr: t.pr } : {}),
    ...(t.workItem ? { workItem: t.workItem } : {}),
    ...(t.iteration ? { iteration: t.iteration } : {}),
    ...(approvedBy ? { approvedBy } : {}),
    ...(approvedAt ? { approvedAt } : {}),
    ...(slug ? { slug } : {}),
    ...(author ? { author } : {}),
    ...(created ? { created } : {}),
  };
  return { ...ticket, cited: index ? citedDocuments(ticket, index) : [] };
}

/**
 * The tickets of the project at `root`, one column per status. With a remote board
 * the statuses come from it; when it cannot be reached, the tickets are still shown,
 * as their files describe them, with the reason.
 */
export async function boardModel(root: string): Promise<BoardModel> {
  const provider = loadBoardConfig(root).provider;
  const tickets = resolveProvider(root);
  // The documents the tickets cite; when one cannot be read, no ticket cites any and
  // the board still loads.
  let index: SpecIndex | null;
  try {
    index = loadIndex(hldRoot(root));
  } catch {
    index = null;
  }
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
      tickets: views
        .filter((t) => t.status === status)
        .map((t) => toBoardTicket(t, provider, index)),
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

/** One block of an artifact's body, as the board draws it. */
export type ArtifactBlock = Block;

/** One line of an artifact's front matter: its key and each of its values. */
export interface FrontMatterLine {
  key: string;
  /** Each value; `id` is set when the value names a document of the project. */
  values: Array<{ text: string; id?: string }>;
}

/** One document whole, as the board's sheet shows it. */
export interface ArtifactView {
  id: string;
  kind: string;
  type: string;
  name: string;
  status: string;
  openQuestions: number;
  frontMatter: FrontMatterLine[];
  /** The `##` sections of the body, Skeleton included, each with its blocks. */
  sections: Array<{ heading: string; blocks: ArtifactBlock[] }>;
  /** Every document ID of the project, so the board can link the ones the body names. */
  known: string[];
}

/** A front matter value as the lines of text the board shows. */
function frontMatterValues(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v));
  if (value === null || value === undefined || value === '') return [];
  if (typeof value === 'object') {
    return Object.entries(value).map(([k, v]) => `${k}: ${String(v)}`);
  }
  return [String(value)];
}

/**
 * One HLD, PRD, FDD or ADR of the project at `root`, for the board's sheet: its front
 * matter line by line, each value that names another document marked with its ID, and
 * its body cut into sections of blocks. Undefined when the ID names no document.
 */
export function artifactModel(root: string, ref: string): ArtifactView | undefined {
  const parsed = parseId(ref);
  if (!parsed || parsed.kind === 'ticket') return undefined;
  const index = loadIndex(hldRoot(root));
  const a = index.get(parsed.id);
  if (!a) return undefined;
  const known = index.all.filter((x) => x.kind !== 'ticket').map((x) => x.id);
  const isKnown = new Set(known);
  const frontMatter = Object.entries(a.frontMatter).map(([key, value]): FrontMatterLine => ({
    key,
    values: frontMatterValues(value).map((text) =>
      key !== 'id' && isKnown.has(text) ? { text, id: text } : { text },
    ),
  }));
  const body = splitFrontMatter(a.text)?.body ?? a.text;
  const sections: ArtifactView['sections'] = [];
  for (const block of readBlocks(body)) {
    if (block.type === 'heading' && block.level === 1) continue;
    if (block.type === 'heading' && block.level === 2) {
      sections.push({ heading: block.text, blocks: [] });
      continue;
    }
    sections[sections.length - 1]?.blocks.push(block);
  }
  return {
    id: a.id,
    kind: a.kind,
    type: typeOf(a),
    name: nameOf(a),
    status: statusOf(a),
    openQuestions:
      typeof a.frontMatter.open_questions === 'number' ? a.frontMatter.open_questions : 0,
    frontMatter,
    sections,
    known,
  };
}
