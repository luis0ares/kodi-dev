import { parse as parseYaml } from 'yaml';
import type { z } from 'zod';
import {
  APPROVER_FIELDS,
  isInForce,
  OPTIONAL_LINK_FIELDS,
  type Mode,
} from '../templates/artifact.js';
import { hasComment, splitFrontMatter } from '../templates/markdown.js';
import { dependencyIssues } from '../providers/sub-tasks.js';
import { isEmpty, type ParsedArtifact } from '../templates/parse.js';
import type { TemplateDef } from '../templates/registry.js';
import {
  defOf,
  expectedFields,
  idOf,
  inForce,
  listOf,
  parseOf,
  statusOf,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';
import { chainOf, currentDerivedRows, derivedTableInSync, syncDerivedTable } from './chain.js';
import { writeFileAtomic } from './files.js';
import { isWaiting } from './links.js';
import { ID_PREFIX, KIND_FOLDER, parseId, type SpecKind } from './store.js';

export type Severity = 'error' | 'warning';

export interface Finding {
  /** The artifact the finding is about. */
  id: string;
  rule: string;
  severity: Severity;
  message: string;
}

export interface LintOptions {
  /**
   * Lint as if the artifact had this status. A status change checks the artifact
   * against the status it is moving to, since most rules start to bind there.
   */
  as?: string;
}

/** The kinds each list field of the front matter may point to, per kind of artifact. */
export const LINK_KINDS: Record<SpecKind, Partial<Record<string, SpecKind[]>>> = {
  hld: {},
  prd: { derived_from: ['hld', 'prd'], related_adrs: ['adr'] },
  fdd: { derived_from: ['prd'], related_adrs: ['adr'] },
  adr: { derived_from: ['hld', 'prd', 'fdd'] },
  ticket: { derived_from: ['prd', 'fdd'], related_adrs: ['adr'], depends_on: ['ticket'] },
};

/** The prefix of the rules that belong to one kind of artifact (`PRD-01`, `TKT-03`). */
const RULE_PREFIX: Record<SpecKind, string> = {
  hld: 'HLD',
  prd: 'PRD',
  fdd: 'FDD',
  adr: 'ADR',
  ticket: 'TKT',
};

/** The rule that flags a C4 diagram of a level the kind of artifact does not use. */
const C4_RULE: Record<SpecKind, string> = {
  hld: 'HLD-04',
  prd: 'PRD-07',
  fdd: 'FDD-07',
  adr: 'ADR-08',
  ticket: 'TKT-08',
};

/** The filled rows of the Open Questions table: the ones whose Question cell is written. */
export function openQuestionCount(parsed: Pick<ParsedArtifact, 'sections'>): number {
  const rows = parsed.sections.openQuestions;
  if (!Array.isArray(rows)) return 0;
  return rows.filter(
    (r) => typeof (r as { question?: unknown }).question === 'string' && r.question.trim(),
  ).length;
}

/** The text of a file outside its code fences. */
function prose(text: string): string {
  let inFence = false;
  return text
    .split('\n')
    .filter((line) => {
      if (/^```/.test(line)) {
        inFence = !inFence;
        return false;
      }
      return !inFence;
    })
    .join('\n');
}

/** Check one artifact against every rule that applies to its kind, type and status. */
export function lintArtifact(index: SpecIndex, a: SpecArtifact, opts: LintOptions = {}): Finding[] {
  const out: Finding[] = [];
  const add = (rule: string, severity: Severity, message: string) =>
    out.push({ id: a.id, rule, severity, message });

  const split = splitFrontMatter(a.text);
  if (!split) {
    add('FM-01', 'error', 'the file does not start with a front matter block');
    return out;
  }
  try {
    parseYaml(split.yaml);
  } catch (e) {
    add('FM-01', 'error', `front matter is not valid YAML: ${e instanceof Error ? e.message : e}`);
    return out;
  }
  const fm = a.frontMatter;
  if (fm.artifact !== a.kind) {
    add(
      'FM-05',
      'error',
      `artifact is "${String(fm.artifact)}", but the file is a ${a.kind} ` +
        `(${KIND_FOLDER[a.kind] || 'the HLD folder'})`,
    );
  }
  const def = defOf(a, index.provider);
  if (!def) {
    add('FM-05', 'error', `type "${String(fm.type)}" is not a type of ${ID_PREFIX[a.kind]}`);
    return out;
  }

  const keys = Object.keys(a.stored);
  const expected = expectedFields(a.stored, def);
  if (keys.join(',') !== expected.join(',')) {
    add(
      'FM-02',
      'error',
      `front matter fields are [${keys.join(', ')}]; expected exactly ` +
        `[${def.frontMatterFields.join(', ')}], in that order`,
    );
  }
  if (fm.id !== a.id) add('FM-03', 'error', `id is "${String(fm.id)}"; the file name says ${a.id}`);
  if (fm.slug !== a.slug) {
    add('FM-04', 'error', `slug is "${String(fm.slug)}"; the file name says ${a.slug}`);
  }

  const ticket = a.kind === 'ticket';
  const as = opts.as ?? statusOf(a);
  lintApprover(fm, ticket ? undefined : as, add);
  const strict = ticket || as !== 'draft';
  const mode: Mode = strict ? 'complete' : 'draft';
  const parsed = parseOf(a, def);

  const want = Object.values(def.headings);
  const got = parsed.found.map((f) => f.heading);
  const numbered = parsed.found.every((f, i) => f.number === i + 1);
  if (got.join('\n') !== want.join('\n') || !numbered) {
    add(
      'SEC-01',
      'error',
      `sections are [${parsed.found.map((f) => `${f.number}. ${f.heading}`).join(' | ')}]; ` +
        `the ${def.type} template has [${want.map((h, i) => `${i + 1}. ${h}`).join(' | ')}]`,
    );
  }
  for (const issue of parsed.issues) add('SEC-05', 'error', issue);

  const count = openQuestionCount(parsed);
  if (fm.open_questions !== count) {
    add(
      'OQ-02',
      'error',
      `open_questions is ${String(fm.open_questions)} but Open Questions has ${count} filled ` +
        `row${count === 1 ? '' : 's'}: run kodi spec lint ${a.id} --fix`,
    );
  }

  const doc = { frontMatter: fm, skeleton: parsed.skeleton, sections: parsed.sections };
  const result = def.schema(mode).safeParse(doc);
  if (!result.success) {
    for (const issue of result.error.issues.flatMap(flatten)) {
      if (issue.path.join('.') === 'frontMatter.open_questions' && issue.code === 'custom')
        continue;
      // A link that is not an ID is reported with the links, by what it names.
      if (
        issue.code === 'invalid_string' &&
        LINK_PAIRS.some(({ field }) => issue.path[1] === field)
      )
        continue;
      add(ruleFor(a.kind, issue), 'error', `${where(def, issue.path)}${issue.message}`);
    }
  }

  // A ticket follows its type alone: a list its draft leaves empty stays empty.
  if (strict && !ticket) {
    for (const [field, heading] of Object.entries(def.headings)) {
      if (field !== 'openQuestions' && isEmpty(parsed.sections[field])) {
        add(
          'SEC-03',
          'error',
          `${heading}: the section is empty; write its content, or N/A and why`,
        );
      }
    }
  }

  const text = prose(split.body);
  if (hasComment(a.text)) {
    add('SEC-04', ticket ? 'warning' : 'error', 'the file holds an HTML comment');
  }
  if (ticket || isInForce(as)) {
    const severity: Severity = ticket ? 'warning' : 'error';
    const placeholder = /\{[A-Za-z][A-Za-z0-9 _-]*\}/.exec(text);
    if (placeholder) add('SEC-04', severity, `a placeholder is left: ${placeholder[0]}`);
    if (/\bTBD\b/.test(text)) add('SEC-04', severity, 'a "TBD" is left');
  }

  lintLinks(index, a, add);
  if (a.kind === 'prd' || a.kind === 'fdd' || a.kind === 'adr') {
    lintReplacement(index, a, add);
    lintBothSides(index, a, add);
    lintStatusFitsLinks(index, a, as, add);
    lintNotMigrated(a, add);
  }
  if (a.kind === 'hld') lintHld(index, a, parsed, as, add);
  if (a.kind === 'prd') lintPrd(parsed, add);
  if (a.kind === 'fdd') lintFdd(index, a, parsed, add);
  if (a.kind === 'adr') lintAdr(index, a, parsed, add);
  if (a.kind === 'ticket') lintTicket(index, a, parsed, add);
  return out;
}

type Add = (rule: string, severity: Severity, message: string) => void;

/**
 * The approver and the approval date come as a pair. A document carries them only
 * from its approval on; `status` is undefined for a ticket.
 */
function lintApprover(fm: Record<string, unknown>, status: string | undefined, add: Add): void {
  const present = APPROVER_FIELDS.filter((k) => k in fm);
  if (!present.length) return;
  if (present.length === 1) {
    const missing = APPROVER_FIELDS.find((k) => !present.includes(k));
    add('FM-07', 'error', `${present[0]} is set without ${missing}; the approval writes both`);
  }
  if (status === 'draft' || status === 'review') {
    add(
      'FM-07',
      'error',
      `${present.join(' and ')}: a ${status} document has no approver; ` +
        'they are written on approval and removed on reopen',
    );
  }
}

/** What a document fails of its type, one line each, in the words of the document. */
export function schemaIssues(def: TemplateDef, error: z.ZodError): string[] {
  return error.issues.flatMap(flatten).map((issue) => `${where(def, issue.path)}${issue.message}`);
}

/**
 * A union error says only "invalid input". Take the branch that fits what was
 * written: not the "N/A" one when content was written, not the empty-cell one when a
 * value was.
 */
function flatten(issue: z.ZodIssue): z.ZodIssue[] {
  if (issue.code !== 'invalid_union') return [issue];
  const depth = issue.path.length;
  const beside = (i: z.ZodIssue) =>
    ['notApplicable', 'promotedTo'].includes(String(i.path[i.path.length - 1])) ||
    i.code === 'invalid_literal' ||
    (i.code === 'invalid_type' && i.path.length === depth && i.expected === 'object');
  const branches = issue.unionErrors.map((e) => e.issues);
  const fitting = branches.filter((b) => !b.some(beside));
  return (fitting[0] ?? branches[branches.length - 1] ?? []).flatMap(flatten);
}

/** Where an issue is, in the words of the document: the section heading, then the path in it. */
function where(def: TemplateDef, path: Array<string | number>): string {
  const [top, field, ...rest] = path;
  if (top === 'frontMatter') return field === undefined ? 'front matter: ' : `${field}: `;
  if (top === 'skeleton') return `Skeleton, ${def.headings[String(field)] ?? field}: `;
  if (top !== 'sections' || field === undefined) return '';
  const tail = rest.map((p) => (typeof p === 'number' ? `row ${p + 1}` : p)).join(' › ');
  return `${def.headings[String(field)] ?? field}${tail ? ` › ${tail}` : ''}: `;
}

/** The rule a schema issue falls under. */
function ruleFor(kind: SpecKind, issue: z.ZodIssue): string {
  const [top, field] = issue.path;
  const last = issue.path[issue.path.length - 1];
  const has = (key: string) => issue.path.includes(key);
  const own = (n: string) => `${RULE_PREFIX[kind]}-${n}`;
  if (top === 'frontMatter') {
    if (field === 'id') return 'FM-03';
    if (field === 'slug') return 'FM-04';
    if (field === 'artifact' || field === 'type' || field === 'status') return 'FM-05';
    if (['author', 'created', ...APPROVER_FIELDS].includes(String(field))) return 'FM-06';
    if (field === 'derived_from') return own('01');
    if (field === 'related_adrs' || field === 'depends_on') return 'REF-01';
    if (field === 'superseded_by') return kind === 'adr' ? 'ADR-09' : own('08');
    if (field === 'deprecated_reason') return 'FM-06';
    if (OPTIONAL_LINK_FIELDS.includes(String(field))) return 'LNK-02';
    return 'FM-02';
  }
  if (top === 'skeleton') return 'SEC-02';
  if (field === 'openQuestions') return 'OQ-01';
  if (field === 'diagrams') {
    // A C4 diagram of a level this kind of artifact does not use lands among the others.
    return /received '(?:C4|classDiagram)/.test(issue.message) ? C4_RULE[kind] : 'DIA-01';
  }
  if (/IDs must be unique/.test(issue.message)) return kind === 'ticket' ? own('04') : own('02');
  if (kind === 'prd') {
    if (has('acceptanceCriteria')) return 'PRD-05';
    if (last === 'priority') return 'PRD-03';
  }
  if (kind === 'fdd' && field === 'useCases') return 'FDD-04';
  if (kind === 'adr') {
    if (field === 'decision') return 'ADR-02';
    if (field === 'prosAndConsOfTheOptions') return 'ADR-04';
    if (last === 'chosenOption') return 'ADR-05';
    if (has('consequences') && last === 'type') return 'ADR-06';
  }
  if (kind === 'ticket') {
    if (field === 'acceptanceCriteria') return 'TKT-03';
    if (field === 'subTasks') {
      if (/promoted/.test(issue.message)) return 'TKT-06';
      if (has('dependsOn')) return 'TKT-09';
      return last === 'status' ? 'TKT-05' : 'TKT-04';
    }
  }
  return issue.path.length === 2 ? 'SEC-03' : 'TYPE-01';
}

/** Every ID in a list field resolves, is of an allowed kind, and appears once. */
function lintLinks(index: SpecIndex, a: SpecArtifact, add: Add): void {
  for (const [field, kinds] of Object.entries(LINK_KINDS[a.kind])) {
    const ids = listOf(a, field);
    for (const id of ids) {
      const target = index.get(id);
      if (!target) add('REF-01', 'error', `${field}: ${id} does not exist`);
      else if (!kinds!.includes(target.kind)) {
        add(
          'REF-01',
          'error',
          `${field}: ${id} is a ${ID_PREFIX[target.kind]}; expected ` +
            kinds!.map((k) => ID_PREFIX[k]).join(' or '),
        );
      } else if (hasLeftForce(target) && a.kind !== 'adr') {
        add(
          `${RULE_PREFIX[a.kind]}-0${a.kind === 'ticket' ? 7 : 6}`,
          'warning',
          `${field}: ${id} is ${statusOf(target)}`,
        );
      }
      if (id === a.id) add('REF-02', 'error', `${field}: the artifact references itself`);
    }
    if (new Set(ids).size !== ids.length) add('REF-02', 'error', `${field}: an ID is listed twice`);
  }
}

/** The rule that checks `superseded_by`, per kind. */
const SUPERSEDE_RULE: Partial<Record<SpecKind, string>> = {
  prd: 'PRD-08',
  fdd: 'FDD-08',
  adr: 'ADR-09',
};

/** Whether a document is superseded or deprecated. */
const hasLeftForce = (a: SpecArtifact): boolean =>
  statusOf(a) === 'superseded' || statusOf(a) === 'deprecated';

/** The replacement a document names exists, is of its own kind and is not itself. */
function lintReplacement(index: SpecIndex, a: SpecArtifact, add: Add): void {
  const rule = SUPERSEDE_RULE[a.kind]!;
  const by = a.frontMatter.superseded_by;
  if (by === null || by === undefined || by === '') return;
  const target = typeof by === 'string' ? index.get(by) : undefined;
  if (!target || target.kind !== a.kind) {
    add(rule, 'error', `superseded_by: ${String(by)} is not an existing ${ID_PREFIX[a.kind]}`);
  } else if (target.id === a.id) add(rule, 'error', 'superseded_by: the artifact names itself');
}

/** Each field that links two documents of a kind, and the field that answers it on the other. */
const LINK_PAIRS = [
  { field: 'superseded_by', other: 'supersedes' },
  { field: 'supersedes', other: 'superseded_by' },
  { field: 'amended_by', other: 'amends' },
  { field: 'amends', other: 'amended_by' },
];

/** The IDs a link field holds, whether it takes one or a list. */
function linkedIds(a: SpecArtifact, field: string): string[] {
  const one = idOf(a, field);
  return one ? [one] : listOf(a, field);
}

/** Every link names a document of the same kind, once, and that document links back. */
function lintBothSides(index: SpecIndex, a: SpecArtifact, add: Add): void {
  for (const { field, other } of LINK_PAIRS) {
    const ids = linkedIds(a, field);
    // The rule of the kind reports a `superseded_by` that names nothing.
    const report = field !== 'superseded_by';
    for (const id of new Set(ids)) {
      const target = index.get(id);
      if (!target || target.kind !== a.kind) {
        if (report)
          add('LNK-02', 'error', `${field}: ${id} is not an existing ${ID_PREFIX[a.kind]}`);
      } else if (target.id === a.id) {
        if (report) add('LNK-02', 'error', `${field}: the artifact names itself`);
      } else if (!linkedIds(target, other).includes(a.id)) {
        add('LNK-01', 'error', `${field}: ${id} does not name this document in ${other}`);
      }
    }
    if (new Set(ids).size !== ids.length) {
      add('LNK-02', 'error', `${field}: an ID is listed twice`);
    }
  }
}

/** The status `as` is the one the links of the document give it. */
function lintStatusFitsLinks(index: SpecIndex, a: SpecArtifact, as: string, add: Add): void {
  const wrong = (message: string) => add('LNK-03', 'error', message);
  const correction = listOf(a, 'amended_by').find((id) => {
    const c = index.get(id);
    return c !== undefined && c.kind === a.kind && inForce(c);
  });
  const by = idOf(a, 'superseded_by');
  if (as === 'superseded') {
    const target = index.get(by ?? '');
    if (!by) wrong('superseded needs superseded_by');
    else if (target && isWaiting(target)) {
      wrong(`superseded_by: ${by} is ${statusOf(target)}, so it replaced nothing`);
    }
  }
  if (as === 'amended' && !correction) wrong('amended needs a correction in force in amended_by');
  if (as === 'approved' && correction) {
    wrong(`approved, but ${correction} in amended_by is in force: it is amended`);
  }
  if ((as === 'superseded' || as === 'deprecated') && correction) {
    wrong(`${as}, but its correction ${correction} is still in force`);
  }
  if (as !== 'deprecated' && 'deprecated_reason' in a.frontMatter) {
    wrong('deprecated_reason belongs to a deprecated document only');
  }
  if ((as === 'draft' || as === 'review') && 'amended_by' in a.frontMatter) {
    wrong(`a ${as} document has no amended_by`);
  }
}

/** A document whose front matter is still in the shape an earlier kodi wrote. */
function lintNotMigrated(a: SpecArtifact, add: Add): void {
  const warn = (message: string) => add('LNK-04', 'warning', message);
  if (a.stored.status !== a.frontMatter.status) {
    warn(
      `not migrated: it was replaced by ${idOf(a, 'superseded_by')}, so it is superseded; ` +
        'run kodi upgrade',
    );
  }
  if ('supersedes' in a.frontMatter && !('supersedes' in a.stored)) {
    warn(
      `not migrated: supersedes is missing ${listOf(a, 'supersedes').join(', ')}; run kodi upgrade`,
    );
  }
  if (statusOf(a) === 'deprecated' && !idOf(a, 'deprecated_reason')) {
    warn(`deprecated with no reason; record it with kodi spec deprecate ${a.id} --reason "<why>"`);
  }
}

function lintHld(
  index: SpecIndex,
  a: SpecArtifact,
  parsed: ParsedArtifact,
  as: string,
  add: Add,
): void {
  const rows = currentDerivedRows(index, a);
  for (const row of rows) {
    if (row.id && !index.get(row.id)) {
      add('HLD-01', 'error', `Derived Artifacts: ${row.id} does not exist`);
    }
  }
  if (!derivedTableInSync(index, a)) {
    add(
      'HLD-02',
      'error',
      `Derived Artifacts does not match the artifacts that derive from this HLD ` +
        `(${
          chainOf(index, a)
            .map((x) => x.id)
            .join(', ') || 'none'
        }): ` +
        `run kodi spec lint ${a.id} --fix`,
    );
  }
  const decisions = parsed.sections.keyDecisions;
  const needsAdr =
    Array.isArray(decisions) &&
    decisions.some((d) => (d as { needsAdr?: unknown }).needsAdr === true);
  if (as === 'approved' && needsAdr && !rows.some((r) => r.artifact === 'adr')) {
    add('HLD-03', 'warning', 'a Key Decision needs an ADR, and Derived Artifacts lists none');
  }
}

function lintPrd(parsed: ParsedArtifact, add: Add): void {
  const metrics = parsed.sections.successMetrics;
  if (!Array.isArray(metrics)) return;
  metrics.forEach((m, i) => {
    const row = m as { baseline?: string; target?: string };
    if (!row.baseline?.trim() || !row.target?.trim()) {
      add('PRD-04', 'warning', `Success Metrics › row ${i + 1}: needs a baseline and a target`);
    }
  });
}

interface UseCase {
  id?: string;
  mainFlow?: unknown[];
  otherFlows?: Array<{ id?: string; atStep?: unknown }>;
}

function lintFdd(index: SpecIndex, a: SpecArtifact, parsed: ParsedArtifact, add: Add): void {
  const useCases = (
    Array.isArray(parsed.sections.useCases) ? parsed.sections.useCases : []
  ) as UseCase[];
  const ids = [
    ...useCases.map((u) => u.id ?? ''),
    ...useCases.flatMap((u) => (u.otherFlows ?? []).map((f) => f.id ?? '')),
  ].filter(Boolean);
  if (new Set(ids).size !== ids.length)
    add('FDD-02', 'error', 'Use Cases: UC and AF IDs must be unique');
  for (const u of useCases) {
    for (const flow of u.otherFlows ?? []) {
      const steps = u.mainFlow?.length ?? 0;
      if (typeof flow.atStep === 'number' && (flow.atStep < 1 || flow.atStep > steps)) {
        add(
          'FDD-05',
          'warning',
          `Use Cases › ${u.id} › ${flow.id}: "At step" is ${flow.atStep}; the main flow has ` +
            `${steps} step${steps === 1 ? '' : 's'}`,
        );
      }
    }
  }
  const requirements = parsed.sections.functionalRequirements;
  if (!Array.isArray(requirements)) return;
  const sources = listOf(a, 'derived_from');
  for (const r of requirements as Array<{ id?: string; source?: string }>) {
    const cited = parseId((r.source ?? '').split('#')[0]);
    if (!cited) continue;
    if (!index.get(cited.id)) {
      add(
        'FDD-03',
        'warning',
        `Functional Requirements › ${r.id}: source ${cited.id} does not exist`,
      );
    } else if (!sources.includes(cited.id)) {
      add(
        'FDD-03',
        'warning',
        `Functional Requirements › ${r.id}: source ${cited.id} is not in derived_from`,
      );
    }
  }
}

function lintAdr(index: SpecIndex, a: SpecArtifact, parsed: ParsedArtifact, add: Add): void {
  const options = parsed.sections.consideredOptions;
  if (Array.isArray(options) && options.length < 2) {
    add('ADR-03', 'warning', 'Considered Options: a full ADR weighs at least two options');
  }
  if (!hasLeftForce(a)) return;
  for (const other of index.all) {
    if (!['draft', 'review'].includes(statusOf(other))) continue;
    if (listOf(other, 'related_adrs').includes(a.id)) {
      add(
        'ADR-07',
        'warning',
        `${other.id} (${statusOf(other)}) still lists this ${statusOf(a)} ADR`,
      );
    }
  }
}

function lintTicket(index: SpecIndex, a: SpecArtifact, parsed: ParsedArtifact, add: Add): void {
  const edges = new Map(
    index.all.filter((x) => x.kind === 'ticket').map((x) => [x.id, listOf(x, 'depends_on')]),
  );
  const reaches = (from: string, seen = new Set<string>()): boolean =>
    (edges.get(from) ?? []).some((next) => {
      if (next === a.id) return true;
      if (seen.has(next)) return false;
      seen.add(next);
      return reaches(next, seen);
    });
  if (reaches(a.id)) add('TKT-02', 'error', 'depends_on leads back to this ticket');

  const rows = parsed.sections.subTasks;
  if (!Array.isArray(rows)) return;
  for (const issue of dependencyIssues(rows)) add('TKT-09', 'error', `Sub Tasks: ${issue}`);
  const ids = (rows as Array<{ id?: string }>).map((r) => r.id ?? '');
  const sequence = ids.map((_, i) => `ST-${String(i + 1).padStart(2, '0')}`);
  if (ids.join(',') !== sequence.join(',')) {
    add(
      'TKT-04',
      'error',
      `Sub Tasks: IDs are [${ids.join(', ')}]; expected ${sequence.join(', ')}`,
    );
  }
  for (const row of rows as Array<{ id?: string; status?: unknown; workItem?: unknown }>) {
    for (const state of [row.status, row.workItem]) {
      if (typeof state !== 'object' || state === null || !('promotedTo' in state)) continue;
      const target = index.get(String(state.promotedTo));
      if (target?.kind !== 'ticket') {
        add('TKT-06', 'error', `Sub Tasks › ${row.id}: ${String(state.promotedTo)} does not exist`);
      }
    }
  }
}

/**
 * Rewrite the values the CLI owns: `open_questions`, and in an HLD the Derived
 * Artifacts table. Nothing else in the file changes. Returns what was rewritten.
 */
export function fixArtifact(index: SpecIndex, a: SpecArtifact): string[] {
  const def = defOf(a, index.provider);
  if (!def) return [];
  const fixed: string[] = [];
  const count = openQuestionCount(parseOf(a, def));
  const split = splitFrontMatter(a.text);
  if (split && a.frontMatter.open_questions !== count) {
    const line = /^open_questions:.*$/m;
    if (line.test(split.yaml)) {
      const next = `---\n${split.yaml.replace(line, `open_questions: ${count}`)}\n---\n${split.body}`;
      writeFileAtomic(a.path, next);
      a.text = next;
      a.stored = { ...a.stored, open_questions: count };
      a.frontMatter = { ...a.frontMatter, open_questions: count };
      fixed.push(`open_questions: ${count}`);
    }
  }
  if (a.kind === 'hld' && syncDerivedTable(index, a)) fixed.push('Derived Artifacts');
  return fixed;
}
