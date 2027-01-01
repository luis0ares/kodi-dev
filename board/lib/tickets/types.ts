// What the board draws: the tickets of a project by status, and the documents of
// each planning. This module is a leaf (no fs, no network) so the server code that
// loads a model and the client components that draw it share one set of types.

/**
 * The four ticket statuses, in the fixed order of the columns. The board is a
 * self-contained project and does not import from the CLI, so this is its own copy.
 */
export const TICKET_STATUSES = ['Pending', 'In progress', 'To review', 'Done'] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** One step of a ticket's work. `status` is a word, or `promoted to TASK-NNNN`. */
export interface SubTask {
  id: string;
  subTask: string;
  /** The IDs of the sub tasks of the same ticket it waits for; empty when it waits for none. */
  dependsOn: string[];
  status: string;
  notes?: string;
}

/** A ticket as the board shows it. Every field is picked explicitly when loaded. */
export interface BoardTicket {
  key: string;
  name: string;
  status: TicketStatus;
  /** The HLD the ticket was created under. */
  hld?: string;
  dependsOn: string[];
  derivedFrom: string[];
  relatedAdrs: string[];
  what: string;
  why: string;
  inScope: string[];
  outOfScope: string[];
  acceptanceCriteria: string[];
  subTasks: SubTask[];
  technicalNotes: string[];
  pr?: string;
  /** The issue on Azure DevOps Boards that mirrors the ticket. */
  workItem?: number;
  iteration?: string;
  /** Who approved a local ticket, as `Full Name <email>`. */
  approvedBy?: string;
  /** When a local ticket was approved. */
  approvedAt?: string;
  /** The documents the ticket names that the project holds; an ID not here is plain text. */
  cited: CitedDocument[];
  slug?: string;
  author?: string;
  created?: string;
}

/** A document a ticket names: its ID, without a requirement part, its name and status. */
export interface CitedDocument {
  id: string;
  name: string;
  status: string;
}

/** One board column: a status header + the cards placed in it (may be empty). */
export interface BoardColumn {
  status: TicketStatus;
  tickets: BoardTicket[];
}

/** The whole board model: always the four columns, in the fixed order. */
export interface BoardModel {
  columns: BoardColumn[];
  /** Why the tickets or their statuses could not be read, when they could not. */
  error?: string;
}

/** The statuses a planning document moves through. */
export const DOCUMENT_STATUSES = [
  'draft',
  'review',
  'approved',
  'amended',
  'superseded',
  'deprecated',
] as const;

/** One document of a planning, with what derives from it beneath it. */
export interface DocumentNode {
  id: string;
  /** `hld`, `prd`, `fdd` or `adr`. */
  kind: string;
  type: string;
  name: string;
  status: string;
  openQuestions: number;
  /** The artifacts it derives from besides the one it sits under. */
  alsoFrom: string[];
  children: DocumentNode[];
}

/** One planning: its HLD at the root, and how many tickets came from it. */
export interface Planning extends DocumentNode {
  tickets: number;
}

export interface DocumentsModel {
  hlds: Planning[];
  error?: string;
}

/** One block of a document's body. */
export type ArtifactBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'bullets'; items: string[] }
  | { type: 'ordered'; items: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'text'; text: string };

/** One value of a front matter line. */
export interface FrontMatterValue {
  text: string;
  /** Set when the value names a document. */
  id?: string;
  /** The status of the document named; set only on the corrections of a document. */
  status?: string;
}

/** One line of a document's front matter. */
export interface FrontMatterLine {
  key: string;
  values: FrontMatterValue[];
}

/** One document whole, as the sheet shows it. */
export interface ArtifactView {
  id: string;
  kind: string;
  type: string;
  name: string;
  status: string;
  openQuestions: number;
  frontMatter: FrontMatterLine[];
  sections: Array<{ heading: string; blocks: ArtifactBlock[] }>;
  /** Every document ID of the project: an ID the body names is a link when it is here. */
  known: string[];
}

/** What loading one document gives: the document, or why it could not be read. */
export type ArtifactResult = { artifact: ArtifactView } | { error: string };

/** One project as the sidebar shows it: its name and what it holds. */
export interface ShellProject {
  slug: string;
  artifacts: number;
  tickets: number;
  documents: number;
}

/** What the sidebar draws: every project, and the kodi server's address. */
export interface ShellModel {
  projects: ShellProject[];
  address: string;
}
