import type { ColumnMap } from '../config.js';
import { execRead, execMutate } from '../exec.js';
import { mdToHtml } from '../html.js';
import { splitFrontMatter } from '../templates/markdown.js';
import type { SubTaskStatus, TicketStatus } from '../templates/ticket.js';
import { azFileArg } from '../tmpfile.js';
import {
  backlogIterationName,
  listTeamIterations,
  type AzureIteration,
} from './azure-discovery.js';
import {
  FileTicketProvider,
  subTaskRows,
  type BoardState,
  type SubTaskRow,
  type TicketFile,
} from './base.js';
import type { Iteration, ListOptions, SubTaskState, TicketView } from './types.js';

/**
 * Azure DevOps Boards ticket provider. The ticket is a file in the folder of its HLD,
 * as on every provider, and an Issue work item on Boards mirrors it: the issue's
 * title and description follow the file, and each sub task is a child Task of the
 * issue. The file wins on content; Boards alone holds the status of the ticket and
 * of each sub task, so the file carries none.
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
 * Every field a listing needs is selected, so the query batch-fetches all rows — ONE
 * `az` call regardless of board size, never a per-item `work-item show` (an N+1 that
 * hung large boards). `ids` narrows it to the work items the ticket files name.
 *
 * `excludeState` drops the Done column SERVER-SIDE, which is the whole point of a
 * not-done listing: filtering after the fetch would still transfer (and buffer)
 * every finished ticket. Filtering on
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
  ids?: number[],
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
  const only = ids ? ` AND [System.Id] IN (${ids.join(', ')})` : '';
  return (
    'SELECT [System.Id], [System.Title], [System.State], [System.BoardColumn], ' +
    '[System.IterationPath] ' +
    `FROM WorkItems WHERE [System.WorkItemType] = 'Issue'${scope}${only}${notDone}${iterationClause} ORDER BY [System.Id]`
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
  type: 'Issue' | 'Task' = 'Issue',
): string[] {
  const args = [
    'az',
    'boards',
    'work-item',
    'create',
    '--title',
    title,
    '--type',
    type,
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

/** The state of a child Task for each sub task status, in the Basic process kodi drives. */
export const SUB_TASK_STATES: Record<SubTaskStatus, string> = {
  todo: 'To Do',
  'in progress': 'Doing',
  done: 'Done',
};

/** The sub task status a child Task's state stands for; an unknown state reads as todo. */
export function subTaskStatusFromState(state: string): SubTaskStatus {
  const hit = (Object.keys(SUB_TASK_STATES) as SubTaskStatus[]).find(
    (k) => SUB_TASK_STATES[k] === state,
  );
  return hit ?? 'todo';
}

/** The title of the child Task of one sub task. */
export function subTaskTitle(row: Pick<SubTaskRow, 'id' | 'subTask'>): string {
  return `${row.id} — ${row.subTask}`;
}

/** The link type Boards gives a work item towards one that must finish before it. */
const PREDECESSOR = 'System.LinkTypes.Dependency-Reverse';

/**
 * `az boards work-item relation add | remove`: link `id` to `target`. `parent` makes
 * `id` a child of `target`; `predecessor` says `target` must finish before `id`.
 */
export function relationArgs(
  action: 'add' | 'remove',
  id: string,
  type: 'parent' | 'predecessor',
  target: string,
): string[] {
  return [
    'az',
    'boards',
    'work-item',
    'relation',
    action,
    '--id',
    id,
    '--relation-type',
    type,
    '--target-id',
    target,
    ...(action === 'remove' ? ['--yes'] : []),
    '--output',
    'json',
  ];
}

/** `az boards work-item relation add`: make `child` a child of `parent`. */
export function parentArgs(child: string, parent: string): string[] {
  return relationArgs('add', child, 'parent', parent);
}

/** The WIQL that reads the state of a set of work items in one query. */
export function statesWiql(ids: number[]): string {
  return `SELECT [System.Id], [System.State] FROM WorkItems WHERE [System.Id] IN (${ids.join(', ')})`;
}

export class AzureTicketProvider extends FileTicketProvider {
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
    super('azure', opts.cwd, opts.dryRun);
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

  /** The work items Boards says must finish before `id`: its Predecessor links. */
  private predecessorsOf(id: number): number[] {
    const out = execRead([
      'az',
      'boards',
      'work-item',
      'show',
      '--id',
      String(id),
      '--expand',
      'relations',
      '--output',
      'json',
      ...this.orgArgs(),
    ]);
    const relations: Array<{ rel?: string; url?: string }> = JSON.parse(out).relations ?? [];
    return relations
      .filter((r) => r.rel === PREDECESSOR)
      .map((r) =>
        Number(
          String(r.url ?? '')
            .split('/')
            .pop(),
        ),
      )
      .filter((n) => Number.isInteger(n));
  }

  /**
   * Make the Predecessor links of a ticket's issue say what `depends_on` says: one
   * link to the issue of each ticket it depends on, and no other. Boards is not read
   * for a ticket that has, and had, no dependency.
   */
  private syncDependencies(file: TicketFile, before: TicketFile | undefined, created: boolean) {
    const depsOf = (f?: TicketFile) =>
      (f?.doc.frontMatter.depends_on as string[] | undefined) ?? [];
    if (!depsOf(file).length && !depsOf(before).length) return;
    const others = this.files();
    const wanted = depsOf(file).flatMap((key) => {
      const dep = others.find((f) => f.key === key);
      const id = dep ? this.workItemOf(dep) : undefined;
      return id ? [id] : [];
    });
    const issue = this.workItemOf(file);
    const current = created || issue === undefined ? [] : this.predecessorsOf(issue);
    const self = issue === undefined ? '<new issue>' : String(issue);
    for (const id of wanted.filter((w) => !current.includes(w))) {
      execMutate(
        [...relationArgs('add', self, 'predecessor', String(id)), ...this.orgArgs()],
        this.opts.dryRun,
      );
    }
    for (const id of current.filter((c) => !wanted.includes(c))) {
      execMutate(
        [...relationArgs('remove', self, 'predecessor', String(id)), ...this.orgArgs()],
        this.opts.dryRun,
      );
    }
  }

  /**
   * Make the Predecessor links between the child Tasks of a ticket say what its table
   * says: the others between those Tasks are removed, then the missing ones added. Any other
   * link is left alone, and so is a promoted sub task, which has no child Task. A Task
   * that was not there `before` has no links to read.
   */
  protected async linkSubTasks(file: TicketFile, before?: TicketFile): Promise<string[]> {
    const rows = subTaskRows(file.doc);
    const existing = new Set((before ? subTaskRows(before.doc) : []).map((r) => r.workItem));
    // A preview numbers no new Task.
    const targetOf = (row?: SubTaskRow): string | undefined =>
      row && typeof row.workItem !== 'object'
        ? String(row.workItem ?? `<new ${row.id}>`)
        : undefined;
    const problems: string[] = [];
    const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
    const change = (action: 'add' | 'remove', from: string, to: string, pair: string) => {
      try {
        execMutate(
          [...relationArgs(action, from, 'predecessor', to), ...this.orgArgs()],
          this.opts.dryRun,
        );
      } catch (e) {
        problems.push(
          `${pair} could not be ${action === 'add' ? 'linked' : 'unlinked'}: ${reason(e)}`,
        );
      }
    };
    // Boards refuses a circular link, so a reversed one is removed before the new one is added.
    const stale: Array<() => void> = [];
    const missing: Array<() => void> = [];
    for (const row of rows) {
      const self = targetOf(row);
      if (!self) continue;
      let current: string[] = [];
      if (typeof row.workItem === 'number' && existing.has(row.workItem)) {
        try {
          current = this.predecessorsOf(row.workItem).map(String);
        } catch (e) {
          problems.push(`the links of ${row.id} could not be read: ${reason(e)}`);
          continue;
        }
      }
      for (const other of rows) {
        const target = targetOf(other);
        if (!target) continue;
        const wanted = row.dependsOn?.includes(other.id) ?? false;
        if (wanted === current.includes(target)) continue;
        const pair = `${row.id} → ${other.id}`;
        if (wanted) missing.push(() => change('add', self, target, pair));
        else stale.push(() => change('remove', self, target, pair));
      }
    }
    for (const apply of [...stale, ...missing]) apply();
    return problems;
  }

  /** Fetch a work item's raw id + fields (the fields carry the hidden Kanban
   * column field a move needs). */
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

  /**
   * Where each ticket stands, read from Boards in one query over the issues the
   * files name. A ticket whose issue the query leaves out — Done, or scheduled in
   * another iteration — is not part of the listing.
   */
  protected async boardStates(
    files: TicketFile[],
    opts: ListOptions = {},
  ): Promise<Map<string, BoardState>> {
    const byWorkItem = new Map<number, string>();
    for (const f of files) {
      const id = this.workItemOf(f);
      if (id) byWorkItem.set(id, f.key);
    }
    const states = new Map<string, BoardState>();
    if (!byWorkItem.size) return states;
    const iteration = opts.allIterations
      ? undefined
      : opts.iteration
        ? { path: this.resolveIteration(opts.iteration).path }
        : this.defaultIterationFilter();
    const out = execRead([
      'az',
      'boards',
      'query',
      '--wiql',
      listWiql(this.opts.project, opts.includeDone ? undefined : this.doneState(), iteration, [
        ...byWorkItem.keys(),
      ]),
      '--output',
      'json',
      ...this.scopeArgs(),
    ]);
    for (const row of parseQueryOutput(out)) {
      const id = Number(row.id ?? row.fields?.['System.Id']);
      const key = byWorkItem.get(id);
      if (!key) continue;
      const fields = row.fields ?? {};
      // Prefer the BOARD COLUMN (specific — distinguishes columns that share a state)
      // and fall back to the raw state for items not yet placed on the board.
      const column: string = fields['System.BoardColumn'] ?? fields['System.State'] ?? '';
      const status =
        statusFromColumn(column, this.columns) ??
        statusFromColumn(fields['System.State'] ?? '', this.columns) ??
        'Pending';
      const iterationName = scheduledIterationName(fields['System.IterationPath']);
      states.set(key, { status, ...(iterationName ? { iteration: iterationName } : {}) });
    }
    return states;
  }

  /** The status of each sub task, read from the state of its child Task. */
  protected async subTaskStates(file: TicketFile): Promise<SubTaskState[]> {
    const ids = subTaskRows(file.doc).flatMap((r) =>
      typeof r.workItem === 'number' ? [r.workItem] : [],
    );
    return this.subTaskStatesFrom(file, this.statesOf(ids));
  }

  /** The `System.State` of each work item in `ids`, read in one query. */
  private statesOf(ids: number[]): Map<number, string> {
    const states = new Map<number, string>();
    if (ids.length) {
      const out = execRead([
        'az',
        'boards',
        'query',
        '--wiql',
        statesWiql(ids),
        '--output',
        'json',
        ...this.scopeArgs(),
      ]);
      for (const row of parseQueryOutput(out)) {
        states.set(Number(row.id ?? row.fields?.['System.Id']), row.fields?.['System.State'] ?? '');
      }
    }
    return states;
  }

  private subTaskStatesFrom(file: TicketFile, states: Map<number, string>): SubTaskState[] {
    return subTaskRows(file.doc).map((r) =>
      typeof r.workItem === 'number'
        ? subTaskStatusFromState(states.get(r.workItem) ?? '')
        : typeof r.workItem === 'object'
          ? r.workItem
          : 'todo',
    );
  }

  /** The sub task statuses of many tickets, from the state of every child Task in one query. */
  protected async allSubTaskStates(files: TicketFile[]): Promise<Map<string, SubTaskState[]>> {
    const ids = files.flatMap((f) =>
      subTaskRows(f.doc).flatMap((r) => (typeof r.workItem === 'number' ? [r.workItem] : [])),
    );
    const states = this.statesOf(ids);
    return new Map(files.map((f) => [f.key, this.subTaskStatesFrom(f, states)]));
  }

  /** The ticket's Markdown body as the HTML Boards stores in a description. */
  private descriptionOf(file: TicketFile): string {
    const text = this.render(file);
    return mdToHtml(splitFrontMatter(text)?.body ?? text);
  }

  private createWorkItem(
    type: 'Issue' | 'Task',
    title: string,
    html: string,
    state: string,
  ): number | undefined {
    // Inline HTML, except on Windows where azFileArg swaps in an `@file` ref
    // because the `.cmd` shim truncates a multi-line argv value.
    const res = execMutate(
      createArgs(this.coords(), title, azFileArg(html, 'kodi-wi-'), state, type),
      this.opts.dryRun,
    );
    return res.ran ? Number(JSON.parse(res.stdout).id) : undefined;
  }

  private deleteWorkItem(id: number): void {
    execMutate(
      ['az', 'boards', 'work-item', 'delete', '--id', String(id), '--yes', ...this.scopeArgs()],
      this.opts.dryRun,
    );
  }

  /**
   * Make Boards follow the file: create the issue the first time, a child Task for
   * each new sub task (in the iteration the issue is scheduled in), drop the child of
   * a sub task that is gone, link the issue to the issues of the
   * tickets it depends on, and write the issue's title and description from the file
   * as it now is.
   */
  protected async publish(file: TicketFile, before?: TicketFile): Promise<void> {
    const fm = file.doc.frontMatter;
    const name = String(fm.name ?? '');
    let issue = this.workItemOf(file);
    const created = issue === undefined;
    if (issue === undefined) {
      issue = this.createWorkItem(
        'Issue',
        name,
        this.descriptionOf(file),
        this.stateFor('Pending'),
      );
      if (issue !== undefined) fm.azure = { ...(fm.azure as object | undefined), work_item: issue };
    }
    const parent = issue === undefined ? '<new issue>' : String(issue);

    const rows = subTaskRows(file.doc);
    const old = before ? subTaskRows(before.doc) : [];
    let changed = created ? rows.length > 0 : true;
    // A sub task added to a scheduled ticket joins the same iteration. A new ticket
    // has none yet: scheduling it afterwards carries its sub tasks along.
    const adding = rows.some((r) => r.workItem === undefined);
    const iteration =
      !created && adding && issue !== undefined
        ? (this.showRaw(String(issue)).fields['System.IterationPath'] as string | undefined)
        : undefined;
    for (const row of rows) {
      const was = old.find((r) => r.id === row.id);
      if (row.workItem === undefined) {
        const child = this.createWorkItem(
          'Task',
          subTaskTitle(row),
          mdToHtml(row.notes ?? ''),
          SUB_TASK_STATES.todo,
        );
        execMutate(
          [
            ...parentArgs(child === undefined ? '<new task>' : String(child), parent),
            ...this.orgArgs(),
          ],
          this.opts.dryRun,
        );
        if (child !== undefined) {
          row.workItem = child;
          if (iteration) {
            execMutate(
              [
                ...updateFieldsArgs(String(child), [`System.IterationPath=${iteration}`]),
                ...this.orgArgs(),
              ],
              this.opts.dryRun,
            );
          }
        }
        changed = true;
      } else if (typeof row.workItem === 'number' && was && was.subTask !== row.subTask) {
        execMutate(
          [
            ...updateFieldsArgs(String(row.workItem), [`System.Title=${subTaskTitle(row)}`]),
            ...this.orgArgs(),
          ],
          this.opts.dryRun,
        );
      }
    }
    for (const was of old) {
      const now = rows.find((r) => r.id === was.id);
      if (typeof was.workItem === 'number' && typeof now?.workItem !== 'number') {
        this.deleteWorkItem(was.workItem);
      }
    }
    this.syncDependencies(file, before, created);
    // The description shows the Sub Tasks table, so it is written once the numbers exist.
    if (changed && issue !== undefined) {
      execMutate(
        [...updateArgs(String(issue), this.descriptionOf(file), name), ...this.orgArgs()],
        this.opts.dryRun,
      );
    }
  }

  private mustWorkItem(file: TicketFile): string {
    const id = this.workItemOf(file);
    if (!id)
      throw new Error(`${file.key} names no work item (azure.work_item) in its front matter`);
    return String(id);
  }

  protected async writeStatus(
    file: TicketFile,
    status: TicketStatus,
    assign: boolean,
  ): Promise<void> {
    const id = this.mustWorkItem(file);
    // Move by state AND the card's own Kanban column field, so a hand-off reaches
    // the mapped column even when several columns share the target state. Starting
    // a ticket also assigns it to whoever runs it, so it does not sit unowned.
    const { fields } = this.showRaw(id);
    execMutate(
      this.moveArgs(
        id,
        status,
        kanbanColumnField(fields),
        assign ? this.signedInUser() : undefined,
      ),
      this.opts.dryRun,
    );
  }

  protected async writeSubTaskStatus(
    file: TicketFile,
    row: SubTaskRow,
    status: SubTaskStatus,
  ): Promise<void> {
    if (typeof row.workItem !== 'number') {
      throw new Error(`${file.key} ${row.id} names no child work item`);
    }
    execMutate(
      [
        ...updateFieldsArgs(String(row.workItem), [`System.State=${SUB_TASK_STATES[status]}`]),
        ...this.orgArgs(),
      ],
      this.opts.dryRun,
    );
  }

  protected async unpublish(file: TicketFile): Promise<void> {
    for (const row of subTaskRows(file.doc)) {
      if (typeof row.workItem === 'number') this.deleteWorkItem(row.workItem);
    }
    const id = this.workItemOf(file);
    if (id) this.deleteWorkItem(id);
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

  async setIteration(key: string, iteration: string): Promise<TicketView> {
    const resolved = this.resolveIteration(iteration);
    const file = this.must(key);
    // The issue and each of its child Tasks: a sprint board shows them together.
    const ids = [
      this.mustWorkItem(file),
      ...subTaskRows(file.doc).flatMap((r) =>
        typeof r.workItem === 'number' ? [String(r.workItem)] : [],
      ),
    ];
    for (const id of ids) {
      execMutate(
        [...updateFieldsArgs(id, [`System.IterationPath=${resolved.path}`]), ...this.orgArgs()],
        this.opts.dryRun,
      );
    }
    const view = await this.get(file.key);
    return { ...view!, iteration: leafIterationName(resolved.path) };
  }
}
