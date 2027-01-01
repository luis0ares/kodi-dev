import type { ApproverFields } from '../approval.js';
import type { SubTaskStatus, TicketStatus } from '../templates/ticket.js';

/** Where a sub task stands: one of its statuses, or the ticket it was promoted to. */
export type SubTaskState = SubTaskStatus | { promotedTo: string };

export interface SubTaskRef {
  id: string;
  subTask: string;
  /** The sub tasks of the same ticket that must be settled before this one starts. */
  dependsOn: string[];
  status: SubTaskState;
  notes?: string;
  /** The child work item on Boards that carries the status (azure only). */
  workItem?: number;
}

/** One ticket as a listing shows it. */
export interface TicketRef {
  key: string;
  name: string;
  status: TicketStatus;
  slug: string;
  /** Tickets that must be Done before this one starts. */
  dependsOn: string[];
  /** The HLD whose folder holds the ticket. */
  hld?: string;
  subTasks: SubTaskRef[];
  /** The issue on Boards that mirrors the ticket (azure only). */
  workItem?: number;
  /** The pull request recorded on the ticket, once there is one. */
  pr?: string;
  /** The iteration/sprint the issue is scheduled in (azure only). */
  iteration?: string;
}

/** One ticket whole: what a listing shows, plus the file and what it holds. */
export interface TicketView extends TicketRef {
  path: string;
  frontMatter: Record<string, unknown>;
  skeleton: Record<string, string>;
  sections: Record<string, unknown>;
}

/** A ticket after an edit, with what the human should know about what it kept. */
export interface AmendedTicket extends TicketView {
  warnings: string[];
}

/**
 * One iteration/sprint on a board that supports them (azure only).
 * `id` is the provider-native identifier — Azure's full iteration path
 * (`"Proj\Sprint 3"`) — while `name` is what a
 * human types back on the CLI (`--iteration <name>`).
 */
export interface Iteration {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
  current: boolean;
}

/**
 * Scope of a listing. Done is EXCLUDED by default — the Done column is the only
 * one that grows without bound, and nothing that reads a listing renders it:
 * `tickets list` shows open work, `tree` drops Done nodes outright, and readiness
 * treats an invisible dependency as satisfied. Done tickets are fetched ON DEMAND
 * instead: `tickets list --all`, or a targeted `get` (which never filters).
 */
export interface ListOptions {
  includeDone?: boolean;
  /**
   * Restrict to one named iteration/sprint (azure only — see
   * {@link TicketProvider.listIterations}). Omitted defaults to the CURRENT
   * iteration plus anything not yet scheduled into any iteration; the local
   * provider throws if this is set (it has no iteration concept).
   */
  iteration?: string;
  /** Disable iteration filtering entirely — every ticket regardless of sprint. */
  allIterations?: boolean;
}

export interface ReadyResult {
  ready: TicketRef[];
  blocked: Array<{ ticket: TicketRef; blockedBy: string[] }>;
}

/** What `create` needs besides the draft. */
export interface CreateOptions {
  /** The approved HLD the ticket is created under. */
  hld: string;
  /** `Full Name <email>` of who creates it. */
  author: string;
}

/**
 * The logical ticket interface. A ticket is a file in the folder of its HLD, on
 * every provider. With the local provider the file also holds the status of the
 * ticket and of its sub tasks; with Azure DevOps the file holds none, an issue on
 * Boards mirrors it, and Boards is where every status is read and written.
 */
export interface TicketProvider {
  readonly name: string;
  /** Preview only: a remote board is not changed and no file is written. */
  readonly dryRun: boolean;
  /** The key the next ticket gets (`TASK-NNNN`). */
  nextId(): Promise<string>;
  /** Create a ticket from a JSON draft, once its HLD is ready for tickets. */
  create(draft: unknown, opts: CreateOptions): Promise<TicketView>;
  get(key: string): Promise<TicketView | null>;
  /** Board listing; Done is excluded unless {@link ListOptions.includeDone}. */
  list(opts?: ListOptions): Promise<TicketRef[]>;
  /** Every ticket whole, with where it and each of its sub tasks stands: what a board shows. */
  listViews(opts?: ListOptions): Promise<TicketView[]>;
  /** Every ticket as its file alone describes it, for when a remote board cannot be reached. */
  fileViews(): TicketView[];
  listReady(): Promise<ReadyResult>;
  /**
   * Move a ticket, checking what the status it moves to requires. A local ticket
   * moved to Done records `approver`; Azure DevOps records none.
   */
  setStatus(key: string, status: TicketStatus, approver?: ApproverFields): Promise<TicketView>;
  /** Move a ticket to In progress and, on azure, assign it to whoever runs it. */
  start(key: string): Promise<TicketView>;
  /**
   * Replace a ticket's content from a JSON draft; sub tasks keep their status by ID. A
   * source that left force stays when the ticket already cited it, with a warning.
   */
  amend(key: string, draft: unknown): Promise<AmendedTicket>;
  /** Add dependencies to a ticket. */
  addDependencies(key: string, deps: string[]): Promise<TicketView>;
  /** Record a pull request on a ticket. */
  linkPr(key: string, pr: string): Promise<TicketView>;
  delete(key: string): Promise<void>;
  /** Append a sub task; with no `dependsOn`, it depends on nothing. */
  addSubTask(key: string, text: string, dependsOn?: string[]): Promise<TicketView>;
  /** Move a sub task; it goes in progress only once every one it depends on is settled. */
  setSubTask(key: string, subTask: string, status: SubTaskStatus): Promise<TicketView>;
  /** List every iteration/sprint (azure only). Throws on the local provider, or
   * on azure when iterations aren't configured at all (no team). */
  listIterations(): Promise<Iteration[]>;
  /** Schedule a ticket's issue into a named iteration (azure only). */
  setIteration(key: string, iteration: string): Promise<TicketView>;
}
