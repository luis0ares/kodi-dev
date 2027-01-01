import { readFileSync, rmSync } from 'node:fs';
import { z } from 'zod';
import type { ApproverFields } from '../approval.js';
import {
  inForce,
  listOf,
  loadIndex,
  mustGet,
  statusOf,
  type SpecArtifact,
  type SpecIndex,
} from '../spec/artifacts.js';
import { formatCreated } from '../spec/dates.js';
import { writeFileAtomic } from '../spec/files.js';
import { readiness, Refused, slugify } from '../spec/lifecycle.js';
import { leftForce } from '../spec/links.js';
import { openQuestionCount, schemaIssues } from '../spec/lint.js';
import {
  artifactPathIn,
  formatId,
  hldRoot,
  nextNumber,
  parseId,
  scanArtifacts,
} from '../spec/store.js';
import { Slug } from '../templates/artifact.js';
import { parseArtifact } from '../templates/parse.js';
import { templateDef, type TemplateDef } from '../templates/registry.js';
import { renderArtifact, type ArtifactDocument } from '../templates/render.js';
import {
  isOldSubTaskTable,
  SUB_TASK_STATUSES,
  ticketLayout,
  type Provider,
  type SubTaskStatus,
  type TicketStatus,
} from '../templates/ticket.js';
import { readyFromActive } from './ready.js';
import {
  dependenciesOf,
  dependencyIssues,
  isSettled,
  subTaskId,
  unsettledDependencies,
} from './sub-tasks.js';
import type {
  AmendedTicket,
  CreateOptions,
  Iteration,
  ListOptions,
  ReadyResult,
  SubTaskRef,
  SubTaskState,
  TicketProvider,
  TicketRef,
  TicketView,
} from './types.js';

/** A ticket file read into the shape of its type. */
export interface TicketFile {
  key: string;
  path: string;
  hldFolder: string;
  doc: ArtifactDocument;
  /** Its Sub Tasks table has no "Depends on" column, and a write keeps it so. */
  oldTable?: boolean;
}

/** One row of a ticket's Sub Tasks table, as the file holds it. */
export interface SubTaskRow {
  id: string;
  subTask: string;
  /** The sub tasks that must be settled first; absent in an old table. */
  dependsOn?: string[];
  /** Local board only. */
  status?: SubTaskState;
  /** Azure DevOps only: the child work item, or the ticket the sub task became. */
  workItem?: number | { promotedTo: string };
  notes?: string;
}

/** Where a ticket stands on the board, as its provider reports it. */
export interface BoardState {
  status: TicketStatus;
  iteration?: string;
}

/**
 * A ticket draft: the JSON `kodi tickets create -f` and `amend -f` take. It is the
 * ticket without what the CLI owns (ID, status, author, date, counts).
 */
const TicketDraft = z
  .object({
    name: z.string().trim().min(3, 'name needs at least 3 characters'),
    slug: Slug.optional(),
    derived_from: z.array(z.string()).min(1, 'derived_from needs at least one PRD or FDD'),
    related_adrs: z.array(z.string()).default([]),
    depends_on: z.array(z.string()).default([]),
    skeleton: z.record(z.string()),
    sections: z.record(z.unknown()),
  })
  .strict()
  .superRefine(({ sections }, ctx) => {
    if (!Array.isArray(sections.subTasks)) return;
    (sections.subTasks as Array<Partial<SubTaskRow> | null>).forEach((row, i) => {
      if (z.array(z.string()).safeParse(row?.dependsOn).success) return;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sections', 'subTasks', i, 'dependsOn'],
        message: 'needs the list of the sub tasks it depends on, [] when it depends on none',
      });
    });
  });
type TicketDraft = z.infer<typeof TicketDraft>;

const promotedTo = (state: unknown): string | undefined =>
  typeof state === 'object' && state !== null && 'promotedTo' in state
    ? String(state.promotedTo)
    : undefined;

/** The Sub Tasks rows of a ticket; a section written as "N/A" has none. */
export function subTaskRows(doc: ArtifactDocument): SubTaskRow[] {
  const rows = doc.sections.subTasks;
  return Array.isArray(rows) ? (rows as SubTaskRow[]) : [];
}

/**
 * The links of a ticket's sub tasks on the remote board could not all be made. The ticket
 * itself was written, except in a preview.
 */
export class SubTasksNotLinked extends Refused {
  constructor(
    readonly key: string,
    problems: string[],
    /** What the human should know about what the edit kept. */
    readonly warnings: string[] = [],
    preview = false,
  ) {
    const opening = preview ? `(dry-run) ${key}:` : `${key} was written, but`;
    super(problems.map((problem) => `${opening} ${problem}`).join('\n'));
  }
}

/**
 * What both providers share: a ticket is a file in the `tickets/` folder of its HLD,
 * created from a draft, validated whole on every write. What differs is where the
 * status of a ticket and of its sub tasks lives, and whether a board elsewhere has
 * to follow each change; a provider says so through the abstract methods.
 */
export abstract class FileTicketProvider implements TicketProvider {
  abstract readonly name: string;
  protected readonly root: string;
  protected readonly def: TemplateDef;
  private readonly oldDef: TemplateDef;

  constructor(
    protected readonly kind: Provider,
    cwd = process.cwd(),
    /** Preview only: say what would change on a remote board and write nothing. */
    readonly dryRun = false,
  ) {
    this.root = hldRoot(cwd);
    this.def = templateDef('ticket', 'task', kind);
    this.oldDef = { ...this.def, layout: ticketLayout(kind, true) };
  }

  /** Where each of `files` stands. A ticket left out is not part of this listing. */
  protected abstract boardStates(
    files: TicketFile[],
    opts?: ListOptions,
  ): Promise<Map<string, BoardState>>;
  /** Where each sub task of a ticket stands, in the order of its rows. */
  protected abstract subTaskStates(file: TicketFile): Promise<SubTaskState[]>;
  /** Make a remote board follow a ticket's content; `before` is the ticket as it was. */
  protected abstract publish(file: TicketFile, before?: TicketFile): Promise<void>;
  /**
   * Make the links between the sub tasks on a remote board equal to the table, once the
   * file is written; `before` is the ticket as it was. Returns what could not be linked.
   */
  protected abstract linkSubTasks(file: TicketFile, before?: TicketFile): Promise<string[]>;
  /** Record a new status for a ticket, and who approved it when it moves to Done. */
  protected abstract writeStatus(
    file: TicketFile,
    status: TicketStatus,
    assign: boolean,
    approver?: ApproverFields,
  ): Promise<void>;
  /** Record a new status for one sub task. */
  protected abstract writeSubTaskStatus(
    file: TicketFile,
    row: SubTaskRow,
    status: SubTaskStatus,
  ): Promise<void>;
  /** Remove what a remote board holds for a ticket. */
  protected abstract unpublish(file: TicketFile): Promise<void>;
  abstract listIterations(): Promise<Iteration[]>;
  abstract setIteration(key: string, iteration: string): Promise<TicketView>;

  protected files(): TicketFile[] {
    return scanArtifacts(this.root)
      .filter((a) => a.kind === 'ticket')
      .map((a) => {
        const parsed = parseArtifact(readFileSync(a.path, 'utf-8'), this.def);
        return {
          key: a.id,
          path: a.path,
          hldFolder: a.hldFolder,
          doc: {
            frontMatter: (parsed.frontMatter ?? {}) as Record<string, unknown>,
            skeleton: parsed.skeleton,
            sections: parsed.sections,
          },
          oldTable: isOldSubTaskTable(parsed.blocks.subTasks),
        };
      });
  }

  /** The key a reference names: a ticket ID in any case, padded or not. */
  protected resolveKey(ref: string, files: TicketFile[]): string | undefined {
    const parsed = parseId(ref);
    if (parsed?.kind === 'ticket') return parsed.id;
    return files.find((f) => String(this.workItemOf(f) ?? '') === ref.trim())?.key;
  }

  protected workItemOf(file: TicketFile): number | undefined {
    const azure = file.doc.frontMatter.azure as { work_item?: number } | undefined;
    return typeof azure?.work_item === 'number' ? azure.work_item : undefined;
  }

  protected find(ref: string, files = this.files()): TicketFile | undefined {
    const key = this.resolveKey(ref, files);
    return files.find((f) => f.key === key);
  }

  protected must(ref: string, files = this.files()): TicketFile {
    const file = this.find(ref, files);
    if (!file) throw new Refused(`ticket ${ref} not found`);
    return file;
  }

  /**
   * Refuse a ticket that does not satisfy its type. With `pending`, the numbers a
   * remote board has yet to assign are filled in for the check, so a ticket is
   * validated before anything is created remotely.
   */
  protected validate(file: TicketFile, pending = false): void {
    const issues = dependencyIssues(subTaskRows(file.doc));
    if (issues.length) throw new Refused(issues.join('\n'));
    let doc = file.doc;
    if (pending && this.kind === 'azure') {
      const azure = (doc.frontMatter.azure ?? {}) as Record<string, unknown>;
      doc = {
        ...doc,
        frontMatter: { ...doc.frontMatter, azure: { ...azure, work_item: azure.work_item ?? 1 } },
        sections: {
          ...doc.sections,
          ...(Array.isArray(doc.sections.subTasks)
            ? { subTasks: subTaskRows(doc).map((r) => ({ ...r, workItem: r.workItem ?? 1 })) }
            : {}),
        },
      };
    }
    const result = this.def.schema('complete').safeParse(doc);
    if (!result.success) {
      throw new Refused(
        `${file.key} is not a valid ticket:\n` +
          schemaIssues(this.def, result.error)
            .map((line) => `  - ${line}`)
            .join('\n'),
      );
    }
  }

  /** The ticket as the text of its file. */
  protected render(file: TicketFile): string {
    const def = file.oldTable ? this.oldDef : this.def;
    return renderArtifact(file.doc, def, def.frontMatterFields);
  }

  /** Write a ticket file, with its open-question count recounted. Skipped in a preview. */
  protected save(file: TicketFile, create = false): void {
    if (this.dryRun) return;
    file.doc.frontMatter.open_questions = openQuestionCount(file.doc);
    this.validate(file);
    writeFileAtomic(file.path, this.render(file), { create });
  }

  /** HLD folder -> the ID of the HLD that owns it. */
  private hldIds(): Map<string, string> {
    return new Map(
      scanArtifacts(this.root)
        .filter((a) => a.kind === 'hld')
        .map((a) => [a.hldFolder, a.id]),
    );
  }

  private toRef(
    file: TicketFile,
    state: BoardState,
    subStates: SubTaskState[],
    hlds = this.hldIds(),
  ): TicketRef {
    const fm = file.doc.frontMatter;
    const azure = fm.azure as { pr?: string } | undefined;
    const workItem = this.workItemOf(file);
    const rows = subTaskRows(file.doc);
    const dependencies = dependenciesOf(rows);
    return {
      key: file.key,
      name: String(fm.name ?? ''),
      status: state.status,
      slug: String(fm.slug ?? ''),
      dependsOn: Array.isArray(fm.depends_on) ? (fm.depends_on as string[]) : [],
      hld: hlds.get(file.hldFolder),
      subTasks: rows.map((row, i): SubTaskRef => ({
        id: row.id,
        subTask: row.subTask,
        dependsOn: dependencies[i],
        status: subStates[i] ?? 'todo',
        ...(row.notes ? { notes: row.notes } : {}),
        ...(typeof row.workItem === 'number' ? { workItem: row.workItem } : {}),
      })),
      ...(workItem ? { workItem } : {}),
      ...(azure?.pr ? { pr: azure.pr } : {}),
      ...(state.iteration ? { iteration: state.iteration } : {}),
    };
  }

  private async view(file: TicketFile): Promise<TicketView> {
    const state = (await this.boardStates([file], { includeDone: true, allIterations: true })).get(
      file.key,
    );
    return this.viewWith(file, state ?? { status: 'Pending' });
  }

  private async viewWith(file: TicketFile, state: BoardState): Promise<TicketView> {
    return {
      ...this.toRef(file, state, await this.subTaskStates(file)),
      path: file.path,
      frontMatter: file.doc.frontMatter,
      skeleton: file.doc.skeleton,
      sections: file.doc.sections,
    };
  }

  async nextId(): Promise<string> {
    return formatId('ticket', nextNumber(this.root, 'ticket'));
  }

  async get(key: string): Promise<TicketView | null> {
    const file = this.find(key);
    return file ? this.view(file) : null;
  }

  async list(opts: ListOptions = {}): Promise<TicketRef[]> {
    const files = this.files();
    const states = await this.boardStates(files, opts);
    const hlds = this.hldIds();
    const refs: TicketRef[] = [];
    for (const file of files) {
      const state = states.get(file.key);
      if (!state || (!opts.includeDone && state.status === 'Done')) continue;
      // A listing shows each sub task as the file has it; `get` asks the board.
      const local = subTaskRows(file.doc).map((r): SubTaskState => {
        const to = promotedTo(r.status) ?? promotedTo(r.workItem);
        return to ? { promotedTo: to } : ((r.status as SubTaskStatus | undefined) ?? 'todo');
      });
      refs.push(this.toRef(file, state, local, hlds));
    }
    return refs;
  }

  /** Where each sub task of each ticket stands. A provider with a remote board batches this. */
  protected async allSubTaskStates(files: TicketFile[]): Promise<Map<string, SubTaskState[]>> {
    const out = new Map<string, SubTaskState[]>();
    for (const file of files) out.set(file.key, await this.subTaskStates(file));
    return out;
  }

  private toView(file: TicketFile, ref: TicketRef): TicketView {
    return {
      ...ref,
      path: file.path,
      frontMatter: file.doc.frontMatter,
      skeleton: file.doc.skeleton,
      sections: file.doc.sections,
    };
  }

  async listViews(opts: ListOptions = {}): Promise<TicketView[]> {
    const files = this.files();
    const states = await this.boardStates(files, opts);
    const shown = files.filter((f) => {
      const state = states.get(f.key);
      return state !== undefined && (opts.includeDone || state.status !== 'Done');
    });
    const subStates = await this.allSubTaskStates(shown);
    const hlds = this.hldIds();
    return shown.map((f) =>
      this.toView(f, this.toRef(f, states.get(f.key)!, subStates.get(f.key) ?? [], hlds)),
    );
  }

  fileViews(): TicketView[] {
    const hlds = this.hldIds();
    return this.files().map((f) => {
      const status = (f.doc.frontMatter.status as TicketStatus | undefined) ?? 'Pending';
      const subStates = subTaskRows(f.doc).map((r): SubTaskState => {
        const to = promotedTo(r.status) ?? promotedTo(r.workItem);
        return to ? { promotedTo: to } : ((r.status as SubTaskStatus | undefined) ?? 'todo');
      });
      return this.toView(f, this.toRef(f, { status }, subStates, hlds));
    });
  }

  async listReady(): Promise<ReadyResult> {
    return readyFromActive(await this.list());
  }

  /**
   * Refuse a source that left force; on an edit, one the ticket already cited is kept,
   * and the warning to show is returned.
   */
  private checkInForce(
    index: SpecIndex,
    source: SpecArtifact,
    field: string,
    existing?: SpecArtifact,
  ): string | undefined {
    const left = leftForce(index, source);
    if (!left) return undefined;
    const by = left.by ? ` by ${left.by}` : '';
    if (existing) {
      const cited = [...listOf(existing, 'derived_from'), ...listOf(existing, 'related_adrs')];
      if (!cited.includes(source.id)) {
        throw new Refused(`${existing.id} cannot add ${source.id}: it is ${left.status}${by}`);
      }
      return left.status === 'superseded'
        ? `${existing.id} cites ${source.id}, superseded${by}`
        : `${existing.id} cites ${source.id}, which is deprecated`;
    }
    const why =
      left.status === 'deprecated'
        ? left.reason && `: ${left.reason}`
        : left.byInForce && '; cite the one in force';
    throw new Refused(`${field}: ${source.id} is ${left.status}${by}${why || ''}`);
  }

  /**
   * The artifacts a ticket links to, each checked to exist, to be of the right kind and
   * to be one a ticket may cite. `self` is the ticket being edited, when there is one.
   */
  private checkLinks(
    draft: TicketDraft,
    self?: string,
  ): {
    links: Pick<TicketDraft, 'derived_from' | 'related_adrs' | 'depends_on'>;
    warnings: string[];
  } {
    const index = loadIndex(this.root);
    const ids = (refs: string[], kinds: SpecArtifact['kind'][], field: string) =>
      [...new Set(refs)].map((ref) => {
        const target = mustGet(index, ref);
        if (!kinds.includes(target.kind)) {
          throw new Refused(`${field}: ${target.id} is not one of ${kinds.join(', ')}`);
        }
        if (target.id === self) throw new Refused(`${field}: a ticket cannot reference itself`);
        return target;
      });
    try {
      const sources = ids(draft.derived_from, ['prd', 'fdd'], 'derived_from');
      const adrs = ids(draft.related_adrs, ['adr'], 'related_adrs');
      const existing = self ? mustGet(index, self) : undefined;
      const warnings: string[] = [];
      for (const source of sources) {
        const warning = this.checkInForce(index, source, 'derived_from', existing);
        if (warning) warnings.push(warning);
        else if (!inForce(source) || source.frontMatter.open_questions !== 0) {
          throw new Refused(
            `derived_from: ${source.id} must be in force with no open question ` +
              `(it is ${statusOf(source)}, open questions: ${String(source.frontMatter.open_questions)})`,
          );
        }
      }
      for (const adr of adrs) {
        const warning = this.checkInForce(index, adr, 'related_adrs', existing);
        if (warning) warnings.push(warning);
      }
      return {
        links: {
          derived_from: sources.map((a) => a.id),
          related_adrs: adrs.map((a) => a.id),
          depends_on: ids(draft.depends_on, ['ticket'], 'depends_on').map((a) => a.id),
        },
        warnings,
      };
    } catch (e) {
      throw e instanceof Refused ? e : new Refused(e instanceof Error ? e.message : String(e));
    }
  }

  /** Refuse a dependency that leads back to the ticket that declares it. */
  private assertNoCycle(key: string, deps: string[], files: TicketFile[]): void {
    const edges = new Map(
      files.map((f) => [f.key, (f.doc.frontMatter.depends_on as string[] | undefined) ?? []]),
    );
    edges.set(key, deps);
    const seen = new Set<string>();
    const walk = (at: string, path: string[]): void => {
      for (const next of edges.get(at) ?? []) {
        if (next === key) {
          throw new Refused(`depends_on would form a cycle: ${[...path, next].join(' → ')}`);
        }
        if (seen.has(next)) continue;
        seen.add(next);
        walk(next, [...path, next]);
      }
    };
    walk(key, [key]);
  }

  /** The Sub Tasks rows of a draft, each with an ID and, kept by ID, what it already had. */
  private normalizeSubTasks(sections: Record<string, unknown>, existing: SubTaskRow[]): void {
    if (!Array.isArray(sections.subTasks)) return;
    sections.subTasks = (sections.subTasks as Array<Partial<SubTaskRow>>).map((row, i) => {
      const id = row.id || `ST-${String(i + 1).padStart(2, '0')}`;
      const before = existing.find((r) => r.id === id);
      const { status, workItem: _workItem, ...fields } = row;
      const rest = { ...fields, dependsOn: [...new Set(row.dependsOn)] };
      // A sub task is never promoted from a draft: only an old ticket that says so keeps it.
      const given = promotedTo(status) ? undefined : status;
      return this.kind === 'local'
        ? { ...rest, id, status: before?.status ?? given ?? 'todo' }
        : { ...rest, id, ...(before?.workItem ? { workItem: before.workItem } : {}) };
    });
  }

  private parseDraft(input: unknown): TicketDraft {
    const parsed = TicketDraft.safeParse(input);
    if (parsed.success) return parsed.data;
    throw new Refused(
      'the draft is not in the shape of a ticket:\n' +
        parsed.error.issues
          .map((i) => `  - ${i.path.join('.') || 'draft'}: ${i.message}`)
          .join('\n'),
    );
  }

  private assertHasSubTasks(draft: TicketDraft): void {
    const rows = draft.sections.subTasks;
    if (!Array.isArray(rows) || !rows.length) {
      throw new Refused('a ticket needs at least one sub task');
    }
  }

  /** Bring the links of the sub tasks in line with a ticket already written. */
  private async link(file: TicketFile, before?: TicketFile, warnings?: string[]): Promise<void> {
    const problems = await this.linkSubTasks(file, before);
    if (problems.length) throw new SubTasksNotLinked(file.key, problems, warnings, this.dryRun);
  }

  async create(input: unknown, opts: CreateOptions): Promise<TicketView> {
    const draft = this.parseDraft(input);
    const index = loadIndex(this.root);
    let hld: SpecArtifact;
    try {
      hld = mustGet(index, opts.hld);
    } catch (e) {
      throw new Refused(e instanceof Error ? e.message : String(e));
    }
    const ready = readiness(index, hld);
    if (!ready.ready) {
      throw new Refused(
        `${hld.id} is not ready for tickets:\n` +
          ready.artifacts
            .filter((a) => a.blocking.length)
            .map((a) => `  - ${a.id}: ${a.blocking.join('; ')}`)
            .join('\n'),
      );
    }
    const { links } = this.checkLinks(draft);
    this.assertHasSubTasks(draft);
    const slug = draft.slug ?? slugify(draft.name);
    if (!Slug.safeParse(slug).success || !slug) {
      throw new Refused(`slug "${slug}" must be kebab-case, at most 60 characters`);
    }
    const number = nextNumber(this.root, 'ticket');
    const key = formatId('ticket', number);
    const sections = { ...draft.sections };
    this.normalizeSubTasks(sections, []);
    const file: TicketFile = {
      key,
      path: artifactPathIn(hld.hldFolder, 'ticket', number, slug),
      hldFolder: hld.hldFolder,
      doc: {
        frontMatter: {
          id: key,
          slug,
          name: draft.name,
          artifact: 'ticket',
          type: 'task',
          ...(this.kind === 'local' ? { status: 'Pending' } : {}),
          author: opts.author,
          created: formatCreated(),
          open_questions: openQuestionCount({ sections }),
          ...links,
        },
        skeleton: draft.skeleton,
        sections,
      },
    };
    this.assertNoCycle(key, links.depends_on, this.files());
    this.validate(file, true);
    await this.publish(file);
    this.save(file, true);
    await this.link(file);
    return this.viewWith(file, { status: 'Pending' });
  }

  async amend(key: string, input: unknown): Promise<AmendedTicket> {
    const draft = this.parseDraft(input);
    const files = this.files();
    const file = this.must(key, files);
    const before: TicketFile = { ...file, doc: structuredClone(file.doc) };
    const { links, warnings } = this.checkLinks(draft, file.key);
    this.assertHasSubTasks(draft);
    this.assertNoCycle(file.key, links.depends_on, files);
    const sections = { ...draft.sections };
    this.normalizeSubTasks(sections, subTaskRows(before.doc));
    file.doc = {
      frontMatter: { ...file.doc.frontMatter, name: draft.name, ...links },
      skeleton: draft.skeleton,
      sections,
    };
    file.oldTable = false;
    this.validate(file, true);
    await this.publish(file, before);
    this.save(file);
    await this.link(file, before, warnings);
    return { ...(await this.view(file)), warnings };
  }

  async addDependencies(key: string, deps: string[]): Promise<TicketView> {
    const files = this.files();
    const file = this.must(key, files);
    const added = deps.map((d) => this.must(d, files).key);
    if (added.includes(file.key)) throw new Refused(`${file.key} cannot depend on itself`);
    const current = (file.doc.frontMatter.depends_on as string[] | undefined) ?? [];
    const next = [...new Set([...current, ...added])];
    this.assertNoCycle(file.key, next, files);
    const before: TicketFile = { ...file, doc: structuredClone(file.doc) };
    file.doc.frontMatter.depends_on = next;
    await this.publish(file, before);
    this.save(file);
    return this.view(file);
  }

  async linkPr(key: string, pr: string): Promise<TicketView> {
    const file = this.must(key);
    const azure = (file.doc.frontMatter.azure ?? {}) as Record<string, unknown>;
    file.doc.frontMatter.azure = { ...azure, pr };
    this.save(file);
    return this.view(file);
  }

  async setStatus(
    key: string,
    status: TicketStatus,
    approver?: ApproverFields,
  ): Promise<TicketView> {
    return this.move(key, status, false, approver);
  }

  async start(key: string): Promise<TicketView> {
    return this.move(key, 'In progress', true);
  }

  /**
   * Move a ticket. Starting it needs every ticket it depends on Done; handing it to
   * review needs every sub task settled.
   */
  private async move(
    key: string,
    status: TicketStatus,
    assign: boolean,
    approver?: ApproverFields,
  ): Promise<TicketView> {
    const files = this.files();
    const file = this.must(key, files);
    if (status === 'In progress') {
      const deps = ((file.doc.frontMatter.depends_on as string[] | undefined) ?? [])
        .map((d) => files.find((f) => f.key === d))
        .filter((f): f is TicketFile => f !== undefined);
      const states = await this.boardStates(deps, { includeDone: true, allIterations: true });
      const unmet = deps
        .map((d) => ({ key: d.key, status: states.get(d.key)?.status ?? 'Pending' }))
        .filter((d) => d.status !== 'Done');
      if (unmet.length) {
        throw new Refused(
          `${file.key} cannot start: it depends on ` +
            unmet.map((d) => `${d.key} (${d.status})`).join(', ') +
            ', and each must be Done first',
        );
      }
    }
    if (status === 'To review') {
      const rows = subTaskRows(file.doc);
      const states = await this.subTaskStates(file);
      const open = rows
        .map((r, i) => ({ id: r.id, state: states[i] ?? 'todo' }))
        .filter((r) => !isSettled(r.state));
      if (open.length) {
        throw new Refused(
          `${file.key} cannot move to To review: ` +
            open.map((r) => `${r.id} (${String(r.state)})`).join(', ') +
            ' — every sub task must be done',
        );
      }
    }
    await this.writeStatus(file, status, assign, approver);
    this.save(file);
    const state = (await this.boardStates([file], { includeDone: true, allIterations: true })).get(
      file.key,
    );
    return this.viewWith(file, { ...state, status });
  }

  async delete(key: string): Promise<void> {
    const file = this.must(key);
    await this.unpublish(file);
    if (!this.dryRun) rmSync(file.path);
  }

  async addSubTask(key: string, text: string, dependsOn: string[] = []): Promise<TicketView> {
    const file = this.must(key);
    if (!text.trim()) throw new Refused('a sub task needs its text');
    const before: TicketFile = { ...file, doc: structuredClone(file.doc) };
    const rows = subTaskRows(file.doc);
    const next = Math.max(0, ...rows.map((r) => Number(/^ST-(\d+)$/.exec(r.id)?.[1] ?? 0))) + 1;
    // An old table is written in the new shape, with the order it implied spelled out.
    const implied = dependenciesOf(rows);
    rows.forEach((r, i) => (r.dependsOn = implied[i]));
    file.oldTable = false;
    const row: SubTaskRow = {
      id: `ST-${String(next).padStart(2, '0')}`,
      subTask: text.trim(),
      dependsOn: [...new Set(dependsOn.map(subTaskId))],
      ...(this.kind === 'local' ? { status: 'todo' as const } : {}),
    };
    file.doc.sections.subTasks = [...rows, row];
    this.validate(file, true);
    await this.publish(file, before);
    this.save(file);
    await this.link(file, before);
    return this.view(file);
  }

  private mustRow(file: TicketFile, ref: string): SubTaskRow {
    const id = subTaskId(ref);
    const row = subTaskRows(file.doc).find((r) => r.id === id);
    if (!row) throw new Refused(`${file.key} has no sub task ${ref}`);
    return row;
  }

  async setSubTask(key: string, subTask: string, status: SubTaskStatus): Promise<TicketView> {
    if (!(SUB_TASK_STATUSES as readonly string[]).includes(status)) {
      throw new Refused(`"${status}" is not a sub task status: ${SUB_TASK_STATUSES.join(', ')}`);
    }
    const file = this.must(key);
    const row = this.mustRow(file, subTask);
    const to = promotedTo(row.status) ?? promotedTo(row.workItem);
    if (to) throw new Refused(`${row.id} was promoted to ${to}; its status is that ticket's`);
    if (status === 'in progress') {
      const all = (await this.view(file)).subTasks;
      const missing = unsettledDependencies(
        all.find((s) => s.id === row.id)!,
        all,
      );
      if (missing.length) {
        throw new Refused(
          `${row.id} cannot start: it depends on ` +
            missing.map((d) => `${d.id} (${String(d.status)})`).join(', ') +
            ', and each must be done first',
        );
      }
    }
    await this.writeSubTaskStatus(file, row, status);
    this.save(file);
    return this.view(file);
  }
}
