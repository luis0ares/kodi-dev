import type { ColumnMap } from '../config.js';
import { execRead, execMutate } from '../exec.js';
import { mdToHtml } from '../html.js';
import { azFileArg } from '../tmpfile.js';
import {
  renderTicketMarkdown,
  slugify,
  TicketSchema,
  type StoredTicket,
  type Ticket,
  type TicketStatus,
} from '../templates/legacy-ticket.js';
import {
  backlogIterationName,
  listTeamIterations,
  type AzureIteration,
} from './azure-discovery.js';
import { readyFromActive } from './ready.js';
import type {
  Iteration,
  ListOptions,
  ReadyResult,
  StartProvenance,
  TicketProvider,
  TicketRef,
} from './types.js';

/**
 * Azure DevOps Boards ticket provider. Tickets are ALWAYS created as Issue
 * work-items; the canonical ticket record rides base64-encoded inside a <pre> in
 * the description (Azure strips HTML comments) so it round-trips losslessly.
 *
 * `kodi init` lets the user map each status to a real BOARD COLUMN. The visible
 * `System.BoardColumn` field is a read-only computed mirror (Azure rejects writes
 * with TF401326), so a card is positioned in TWO steps: its `System.State` is set
 * (the writable state a column maps to via `columnStates`), AND — the crucial part
 * when several columns share one state (e.g. a "Doing" and a "To Review" column
 * both mapping to the "Doing" state) — its hidden, WRITABLE per-board Kanban column
 * field is set to the exact column name (see {@link kanbanColumnField}). Without
 * that second write, a hand-off to a shared-state review column would leave the
 * card sitting in the column it was already in. All `az` calls are proxied here;
 * mutations respect dry-run.
 */

// Azure sanitizes rich-text descriptions and STRIPS HTML comments, so the
// canonical record is stored base64-encoded inside a <pre> (which survives).
const MARKER_RE = /kodi:ticket:([A-Za-z0-9+/=]+)/;

/**
 * The per-board hidden field that POSITIONS a card within its column, e.g.
 * `WEF_807161377A2D4EA4BE01F1B411161E5F_Kanban.Column`. Unlike the read-only
 * `System.BoardColumn` mirror, this field is WRITABLE and is the only way to land
 * a card in a specific column when several columns share one `System.State`.
 * The GUID is board-specific, so the field is discovered from the work item
 * itself rather than hard-coded. Returns the field name, or undefined when the
 * card is not yet on a board (a freshly created item before placement).
 */
const KANBAN_COLUMN_FIELD_RE = /^WEF_[0-9A-Fa-f]+_Kanban\.Column$/;

export function kanbanColumnField(fields: Record<string, unknown>): string | undefined {
  return Object.keys(fields).find((k) => KANBAN_COLUMN_FIELD_RE.test(k));
}

/** Escape a value for a single-quoted WIQL string literal (a quote is doubled). */
function wiqlLiteral(value: string): string {
  return value.replace(/'/g, "''");
}

/**
 * How a listing should be scoped by iteration/sprint. Omitted (the third
 * `listWiql` param itself being `undefined`) means "no iteration filter at
 * all" — today's behavior, and what `--all-iterations` asks for explicitly.
 * `{ path, unscheduledName }` is the default (current + unscheduled) filter;
 * pass `unscheduledName: undefined` for a single named-iteration filter with
 * no unscheduled OR clause.
 */
export interface IterationFilter {
  /** The exact `System.IterationPath` to match (and everything under it). */
  path: string;
  /** Also include tickets whose IterationPath equals this (the team's
   * backlog/root iteration name) — omit for a single-iteration-only filter. */
  unscheduledName?: string;
}

/**
 * The WIQL that hydrates the board in one query. The project is pinned via
 * `[System.TeamProject]` because `az boards query` does NOT honour `--project` —
 * it runs the WIQL across the whole ORGANIZATION, so without this filter a
 * multi-project org would leak every other project's Issues into `tickets list`.
 * Every field `parseWorkItem` needs is selected (Description carries the base64
 * marker) so the query batch-fetches all rows — ONE `az` call regardless of board
 * size, never a per-item `work-item show` (an N+1 that hung large boards).
 *
 * `excludeState` drops the Done column SERVER-SIDE, which is the whole point of a
 * not-done listing: descriptions are the bulk of the payload, so filtering after
 * the fetch would still transfer (and buffer) every finished ticket. Filtering on
 * `System.State` rather than `System.BoardColumn` is deliberate — the board-column
 * mirror is empty for a card not yet placed, and in WIQL a `<>` comparison drops
 * empty-valued rows, which would silently hide brand-new tickets. Columns sharing
 * one state are then separated client-side, where the column IS authoritative.
 *
 * `iteration` filters by `System.IterationPath` — deliberately built from
 * RESOLVED LITERAL VALUES, never a WIQL macro. `@project` and `@CurrentIteration`
 * were both live-tested against a real Azure DevOps project: `@project` silently
 * matches zero rows (the REST `wiql` endpoint doesn't expand it), and
 * `@CurrentIteration` hard-errors ("not supported without a team context").
 * `UNDER` (rather than `=`) also correctly includes nested sub-iterations.
 */
export function listWiql(
  project?: string,
  excludeState?: string,
  iteration?: IterationFilter,
): string {
  const scope = project ? ` AND [System.TeamProject] = '${wiqlLiteral(project)}'` : '';
  const notDone = excludeState ? ` AND [System.State] <> '${wiqlLiteral(excludeState)}'` : '';
  const iterationClause = iteration
    ? (() => {
        const under = `[System.IterationPath] UNDER '${wiqlLiteral(iteration.path)}'`;
        if (!iteration.unscheduledName) return ` AND ${under}`;
        const unscheduled = `[System.IterationPath] = '${wiqlLiteral(iteration.unscheduledName)}'`;
        return ` AND (${under} OR ${unscheduled})`;
      })()
    : '';
  return (
    'SELECT [System.Id], [System.Title], [System.State], [System.BoardColumn], ' +
    '[System.Description], [System.IterationPath] ' +
    `FROM WorkItems WHERE [System.WorkItemType] = 'Issue'${scope}${notDone}${iterationClause} ORDER BY [System.Id]`
  );
}

/**
 * Parse the rows from `az boards query --output json`. Az prints an EMPTY string
 * (not `[]`) when the query matches nothing — e.g. a project with no Issues yet —
 * so an empty/whitespace payload yields no rows rather than a JSON parse crash.
 */
export function parseQueryOutput(out: string): any[] {
  return out.trim() ? JSON.parse(out) : [];
}

/** Fallback column names when the state file has none yet. */
export const DEFAULT_COLUMNS: ColumnMap = {
  todo: 'To Do',
  inProgress: 'In Progress',
  toReview: 'To Review',
  done: 'Done',
};

/** Board column a status maps to (new/Pending issues land in the todo column). */
export function columnForStatus(status: TicketStatus, cols: ColumnMap): string {
  switch (status) {
    case 'In progress':
      return cols.inProgress ?? DEFAULT_COLUMNS.inProgress!;
    case 'To review':
      return cols.toReview ?? DEFAULT_COLUMNS.toReview!;
    case 'Done':
      return cols.done ?? DEFAULT_COLUMNS.done!;
    default:
      return cols.todo;
  }
}

/**
 * The `System.State` a board column maps to. Azure boards can have MORE columns
 * than states (several columns sharing one state). `System.BoardColumn` is
 * read-only (Azure rejects writes), so kodi drives the board via the writable
 * `System.State`: it translates the user's chosen column to its state and sets
 * that. A column with no recorded mapping falls back to itself — correct for a
 * board where the column name IS the state name (e.g. a default Basic board).
 */
export function stateForColumn(column: string, columnStates?: Record<string, string>): string {
  return columnStates?.[column] ?? column;
}

/**
 * Parse `az ad signed-in-user show --output json` into an identity `System.AssignedTo`
 * accepts. Prefers `mail`; falls back to the UPN for accounts with no mail attribute
 * (some guest/service accounts). Empty when neither is present.
 */
export function parseSignedInUser(json: string): string {
  const d = JSON.parse(json);
  return (d?.mail || d?.userPrincipalName || '').trim();
}

/** The leaf segment of an Azure iteration path, e.g. `"Proj\Sprint 3"` → `"Sprint 3"`. */
export function leafIterationName(path: string): string {
  return path.split('\\').pop() ?? path;
}

/**
 * A ticket's displayed iteration name from its raw `System.IterationPath`.
 * `undefined` for the bare project-root path (no backslash) — what an
 * unscheduled work item's IterationPath defaults to; showing that as
 * "iteration: Proj" would be misleading rather than informative.
 */
export function scheduledIterationName(path: string | undefined): string | undefined {
  if (!path || !path.includes('\\')) return undefined;
  return leafIterationName(path);
}

/** Inverse mapping: a board column back to a ticket status. */
export function statusFromColumn(column: string, cols: ColumnMap): TicketStatus | undefined {
  if (column === cols.todo) return 'Pending';
  if (column === (cols.inProgress ?? DEFAULT_COLUMNS.inProgress)) return 'In progress';
  if (column === (cols.toReview ?? DEFAULT_COLUMNS.toReview)) return 'To review';
  if (column === (cols.done ?? DEFAULT_COLUMNS.done)) return 'Done';
  return undefined;
}

/** Build the HTML description (human body + base64 canonical marker in a <pre>). */
export function descriptionHtml(t: StoredTicket): string {
  const canonical = Buffer.from(JSON.stringify({ ...t, key: undefined })).toString('base64');
  return `${mdToHtml(renderTicketMarkdown(t))}\n<pre>kodi:ticket:${canonical}</pre>`;
}

/** Reconstruct a stored ticket from a work-item's id, state, and description. */
export function parseWorkItem(
  fields: Record<string, any>,
  id: number,
  cols: ColumnMap = DEFAULT_COLUMNS,
): (StoredTicket & { iteration?: string }) | null {
  const desc: string = fields['System.Description'] ?? '';
  const m = MARKER_RE.exec(desc);
  if (!m) return null;
  let json: string;
  try {
    json = Buffer.from(m[1], 'base64').toString('utf-8');
  } catch {
    return null;
  }
  const parsed = TicketSchema.safeParse(JSON.parse(json));
  if (!parsed.success) return null;
  // Prefer the BOARD COLUMN (specific — distinguishes columns that share a state)
  // and fall back to the raw state for items not yet placed on the board.
  const column: string = fields['System.BoardColumn'] ?? fields['System.State'] ?? '';
  const status = statusFromColumn(column, cols) ?? parsed.data.status;
  const iteration = scheduledIterationName(fields['System.IterationPath']);
  return {
    ...parsed.data,
    key: String(id),
    slug: parsed.data.slug ?? slugify(parsed.data.title),
    status,
    ...(iteration ? { iteration } : {}),
  };
}

/**
 * `descriptionArg` comes from {@link azFileArg}: the inline HTML everywhere, an
 * `@<file>` reference on Windows only — where an inline multi-line value is
 * truncated at its first newline by az's `.cmd` shim. The flag itself is the same
 * on every platform, so this builder does not vary.
 */
export function createArgs(
  coords: { organization?: string; project?: string },
  title: string,
  descriptionArg: string,
  state: string,
): string[] {
  const args = [
    'az',
    'boards',
    'work-item',
    'create',
    '--title',
    title,
    '--type',
    'Issue',
    '--fields',
    `System.State=${state}`,
    '--description',
    descriptionArg,
    '--output',
    'json',
  ];
  if (coords.organization) args.push('--organization', coords.organization);
  if (coords.project) args.push('--project', coords.project);
  return args;
}

/**
 * Args that rewrite a work item's description (and optionally its title) — the
 * ONE place the Windows fix changes the shape of a command rather than just the
 * value of an argument, so the two forms are spelled out side by side.
 *
 * Non-Windows keeps the historical `--fields System.Description=<html>` form,
 * byte for byte. Windows cannot: az expands `@file` only when the WHOLE argument
 * value starts with `@`, and `System.Description=@…` does not, so there is no way
 * to keep the multi-line body off argv through `--fields`. It therefore uses the
 * dedicated `--description @file` flag (and `--title`, since a `--fields` title
 * would have to ride along with the description in the same form).
 *
 * `platform` is injectable so both shapes are testable from one machine.
 */
/**
 * The `--fields` entries a board move writes: the state a column maps to, the
 * hidden Kanban column field when the card is already placed, and, when given, the
 * `System.AssignedTo` identity — `start` uses this last one to assign the ticket to
 * whoever is running it. Exported for testing; used by {@link AzureTicketProvider}.
 */
export function moveFields(
  status: TicketStatus,
  cols: ColumnMap,
  columnStates: Record<string, string> | undefined,
  kanbanField?: string,
  assignedTo?: string,
): string[] {
  const column = columnForStatus(status, cols);
  const fields = [`System.State=${stateForColumn(column, columnStates)}`];
  if (kanbanField) fields.push(`${kanbanField}=${column}`);
  if (assignedTo) fields.push(`System.AssignedTo=${assignedTo}`);
  return fields;
}

export function updateArgs(
  key: string,
  html: string,
  title?: string,
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (platform === 'win32') {
    const args = ['az', 'boards', 'work-item', 'update', '--id', key];
    args.push('--description', azFileArg(html, 'kodi-wi-', platform));
    if (title) args.push('--title', title);
    return args;
  }
  const fields = [`System.Description=${html}`];
  if (title) fields.push(`System.Title=${title}`);
  return updateFieldsArgs(key, fields);
}

/**
 * `az boards work-item update --id <id> --fields <pair> <pair> …` — EVERY pair must
 * ride ONE `--fields` flag. az registers `--fields` as a single `nargs='*'` argument,
 * so a REPEATED flag does not accumulate: argparse's default `store` action keeps only
 * the LAST occurrence and every earlier pair is dropped without a warning. Emitting one
 * flag per pair is what made `kodi tickets start` assign the work item (the last pair)
 * while silently discarding the state + Kanban column writes that move its card.
 */
export function updateFieldsArgs(id: string, fields: string[]): string[] {
  const args = ['az', 'boards', 'work-item', 'update', '--id', id];
  if (fields.length) args.push('--fields', ...fields);
  return args;
}

export class AzureTicketProvider implements TicketProvider {
  readonly name = 'azure';
  private readonly columns: ColumnMap;
  private readonly columnStates?: Record<string, string>;
  constructor(
    private readonly opts: {
      organization?: string;
      project?: string;
      dryRun: boolean;
      cwd?: string;
      columns?: ColumnMap;
      /** Board-column → System.State map (see BoardConfig.columnStates). */
      columnStates?: Record<string, string>;
      /** Team that owns the board — required for iteration discovery
       * (`listIterations`/`setIteration`/the default current-iteration filter). */
      team?: string;
    },
  ) {
    this.columns = opts.columns ?? DEFAULT_COLUMNS;
    this.columnStates = opts.columnStates;
  }

  /**
   * The writable state for a logical status. The user maps each status to a BOARD
   * COLUMN in `kodi init`, but `System.BoardColumn` is a read-only computed field
   * (Azure rejects writes with TF401326), so the state kodi can set is
   * `System.State`. We translate the chosen column → the state it maps to (via
   * `columnStates`) and set that. On its own this cannot distinguish columns that
   * share a state — {@link moveArgs} also writes the Kanban column field for that.
   */
  private stateFor(status: TicketStatus): string {
    return stateForColumn(columnForStatus(status, this.columns), this.columnStates);
  }

  /**
   * Move work-item `id` to the column a logical status maps to. Sets `System.State`
   * (the writable state field) AND, when the card is already on the board so its
   * hidden Kanban column field exists, that column field — the only field that
   * lands the card in the exact column when several columns share a state. Passing
   * both keeps the card's state and column consistent in a single update; when the
   * Kanban field is absent (a not-yet-placed item) the state write alone still
   * moves it, and Azure places it in the default column for that state.
   */
  private moveArgs(
    id: string,
    status: TicketStatus,
    kanbanField?: string,
    assignedTo?: string,
  ): string[] {
    const fields = moveFields(status, this.columns, this.columnStates, kanbanField, assignedTo);
    // All pairs go on ONE `--fields` flag — see {@link updateFieldsArgs} for why
    // repeating the flag drops every pair but the last.
    return [...updateFieldsArgs(id, fields), ...this.orgArgs()];
  }

  /**
   * The signed-in `az` user's identity, for `System.AssignedTo` on `start`. Best-
   * effort: returns '' (skip assignment) when the lookup fails — e.g. a
   * service-principal login has no interactive user to assign to.
   */
  private signedInUser(): string {
    try {
      return parseSignedInUser(
        execRead(['az', 'ad', 'signed-in-user', 'show', '--output', 'json']),
      );
    } catch {
      return '';
    }
  }

  private coords() {
    return { organization: this.opts.organization, project: this.opts.project };
  }

  // `az boards work-item show/update` accept ONLY --organization; `delete` and
  // `query` also need --project. `az` flag support is inconsistent per subcommand.
  private orgArgs(): string[] {
    return this.opts.organization ? ['--organization', this.opts.organization] : [];
  }

  private scopeArgs(): string[] {
    const a: string[] = [...this.orgArgs()];
    if (this.opts.project) a.push('--project', this.opts.project);
    return a;
  }

  async nextId(): Promise<string> {
    return '(assigned by azure on create)';
  }

  async create(input: Ticket): Promise<StoredTicket> {
    const slug = input.slug ?? slugify(input.title);
    const draft: StoredTicket = { ...input, key: '(pending)', slug };
    // Inline HTML, except on Windows where azFileArg swaps in an `@file` ref
    // because the `.cmd` shim truncates a multi-line argv value.
    const descriptionArg = azFileArg(descriptionHtml(draft), 'kodi-wi-');
    const res = execMutate(
      createArgs(this.coords(), input.title, descriptionArg, this.stateFor(input.status)),
      this.opts.dryRun,
    );
    if (!res.ran) return { ...draft, key: '(dry-run)' };
    const id = String(JSON.parse(res.stdout).id);
    return { ...draft, key: id };
  }

  /** Fetch a work item's raw id + fields (the fields carry both the canonical
   * marker AND the hidden Kanban column field a move needs). */
  private showRaw(key: string): { id: number; fields: Record<string, unknown> } {
    const out = execRead([
      'az',
      'boards',
      'work-item',
      'show',
      '--id',
      key,
      '--output',
      'json',
      ...this.orgArgs(),
    ]);
    const wi = JSON.parse(out);
    return { id: wi.id, fields: wi.fields ?? {} };
  }

  async get(key: string): Promise<(StoredTicket & { iteration?: string }) | null> {
    const { id, fields } = this.showRaw(key);
    return parseWorkItem(fields, id, this.columns);
  }

  /** The `System.State` the Done column maps to — what a listing filters out. */
  private doneState(): string {
    return stateForColumn(this.columns.done ?? DEFAULT_COLUMNS.done!, this.columnStates);
  }

  /**
   * Resolve a named iteration (case-insensitive) via `listTeamIterations`.
   * Throws with the available names listed when there's no match — used both
   * by an explicit `--iteration <name>` filter and by `setIteration`, where a
   * silent fallback would be wrong: the user asked for something specific.
   */
  private resolveIteration(name: string): AzureIteration {
    if (!this.opts.team) {
      throw new Error(
        'no team configured for iterations — re-run `kodi init` for an azure board (sets `team` in kodi-dev.yaml).',
      );
    }
    const all = listTeamIterations(
      this.opts.organization ?? '',
      this.opts.project ?? '',
      this.opts.team,
    );
    const match = all.find((i) => i.name.toLowerCase() === name.toLowerCase());
    if (!match) {
      const available = all.map((i) => i.name).join(', ') || '(none configured)';
      throw new Error(`no iteration named "${name}" (available: ${available})`);
    }
    return match;
  }

  /**
   * Best-effort resolution of the default listing filter (current iteration +
   * unscheduled). Returns undefined — degrading the DEFAULT listing to "no
   * iteration filter" — for anything that stops this from resolving (no team
   * configured, the team has no current iteration, a transient discovery
   * failure). Only an EXPLICIT `--iteration <name>` or `listIterations()`
   * surfaces an error; the implicit default never breaks a project that
   * hasn't set up sprints.
   */
  private defaultIterationFilter(): IterationFilter | undefined {
    if (!this.opts.team || !this.opts.organization || !this.opts.project) return undefined;
    try {
      const current = listTeamIterations(
        this.opts.organization,
        this.opts.project,
        this.opts.team,
        undefined,
        'Current',
      )[0];
      if (!current) return undefined;
      const unscheduledName = backlogIterationName(
        this.opts.organization,
        this.opts.project,
        this.opts.team,
      );
      return { path: current.path, unscheduledName };
    } catch {
      return undefined;
    }
  }

  async list(opts?: ListOptions): Promise<TicketRef[]> {
    const iteration = opts?.allIterations
      ? undefined
      : opts?.iteration
        ? { path: this.resolveIteration(opts.iteration).path }
        : this.defaultIterationFilter();
    const out = execRead([
      'az',
      'boards',
      'query',
      '--wiql',
      listWiql(this.opts.project, opts?.includeDone ? undefined : this.doneState(), iteration),
      '--output',
      'json',
      ...this.scopeArgs(),
    ]);
    const rows = parseQueryOutput(out);
    const refs: TicketRef[] = [];
    for (const row of rows) {
      const id = row.id ?? row.fields?.['System.Id'];
      if (id == null) continue;
      const t = parseWorkItem(row.fields ?? {}, Number(id), this.columns);
      if (!t) continue;
      // Second pass on the COLUMN: when several columns share the Done state the
      // server-side state filter is too coarse, and the column is the truth.
      if (!opts?.includeDone && t.status === 'Done') continue;
      refs.push(toRef(t));
    }
    return refs;
  }

  async listReady(): Promise<ReadyResult> {
    return readyFromActive(await this.list());
  }

  async setStatus(key: string, status: TicketStatus, assignedTo?: string): Promise<StoredTicket> {
    const { id, fields } = this.showRaw(key);
    const current = parseWorkItem(fields, id, this.columns);
    if (!current) throw new Error(`work-item ${key} not found`);
    // Move by state AND the card's own Kanban column field, so a hand-off reaches
    // the mapped column even when several columns share the target state.
    execMutate(this.moveArgs(key, status, kanbanColumnField(fields), assignedTo), this.opts.dryRun);
    return { ...current, status };
  }

  async start(key: string, _p: StartProvenance): Promise<StoredTicket> {
    // Assign the work item to whoever is running `start`, so it doesn't land on
    // the board unowned. Best-effort — see `signedInUser`.
    return this.setStatus(key, 'In progress', this.signedInUser());
  }

  async amend(key: string, patch: Partial<Ticket>): Promise<StoredTicket> {
    const current = await this.get(key);
    if (!current) throw new Error(`work-item ${key} not found`);
    const merged: StoredTicket = { ...current, ...patch, key, slug: current.slug };
    const args = updateArgs(key, descriptionHtml(merged), patch.title);
    execMutate([...args, ...this.orgArgs()], this.opts.dryRun);
    return merged;
  }

  async delete(key: string): Promise<void> {
    execMutate(
      ['az', 'boards', 'work-item', 'delete', '--id', key, '--yes', ...this.scopeArgs()],
      this.opts.dryRun,
    );
  }

  async listIterations(): Promise<Iteration[]> {
    if (!this.opts.team) {
      throw new Error(
        'no team configured for iterations — re-run `kodi init` for an azure board (sets `team` in kodi-dev.yaml).',
      );
    }
    const all = listTeamIterations(
      this.opts.organization ?? '',
      this.opts.project ?? '',
      this.opts.team,
    );
    return all.map((i) => ({
      id: i.path,
      name: i.name,
      startDate: i.startDate,
      endDate: i.finishDate,
      current: i.timeFrame === 'current',
    }));
  }

  async setIteration(
    key: string,
    iteration: string,
  ): Promise<StoredTicket & { iteration?: string }> {
    const resolved = this.resolveIteration(iteration);
    const current = await this.get(key);
    if (!current) throw new Error(`work-item ${key} not found`);
    execMutate(
      [...updateFieldsArgs(key, [`System.IterationPath=${resolved.path}`]), ...this.orgArgs()],
      this.opts.dryRun,
    );
    return { ...current, iteration: leafIterationName(resolved.path) };
  }
}

function toRef(t: StoredTicket & { iteration?: string }): TicketRef {
  return {
    key: t.key,
    title: t.title,
    status: t.status,
    slug: t.slug,
    dependencies: t.dependencies,
    track: t.track,
    touch: t.touch,
    ...(t.iteration ? { iteration: t.iteration } : {}),
  };
}
