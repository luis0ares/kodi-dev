import { z } from 'zod';
import {
  kit,
  artifactRef,
  localId,
  Slug,
  Author,
  Created,
  Approver,
  DocumentStatus,
  OTHER_DIAGRAMS,
  diagram,
  unique,
  filled,
  skeletonOf,
  type Mode,
} from '../artifact.js';
import {
  ASSUMPTIONS_AND_CONSTRAINTS,
  col,
  diagrams,
  fields,
  GOALS_AND_NON_GOALS,
  group,
  id,
  OPEN_QUESTIONS,
  record,
  RISKS,
  sub,
  tableOf,
  type Layout,
} from '../layout.js';

export const PRD_TYPES = [
  'feature',
  'module',
  'epic',
  'product',
  'enhancement',
  'integration',
  'general',
] as const;
export type PrdType = (typeof PRD_TYPES)[number];

const C4_KINDS = ['C4Context'] as const;
export const PRIORITIES = ['Must', 'Should', 'Could'] as const;
const LEVELS = ['Low', 'Medium', 'High'] as const;
const CONSTRAINT_TYPES = ['budget', 'time', 'technical', 'legal'] as const;

/** What the rules below read from any PRD, whatever sections its type adds. */
interface CommonPrd {
  frontMatter: { open_questions: number; status: string; superseded_by: string | null };
  sections: {
    openQuestions: unknown[] | { notApplicable: string };
    requirements:
      | { functional: Array<{ id: string }>; nonFunctional: Array<{ id: string }> }
      | { notApplicable: string };
  };
}

/**
 * What every PRD type shares: the front matter, the sections that come before and
 * after the type's own, and the rules that hold for all of them. `document` takes
 * the type's own sections and returns the whole schema.
 */
export const prdBase = <T extends PrdType>(mode: Mode, type: T) => {
  const tools = kit(mode);
  const { Text, rows, list, choice, section, SkeletonLine, OpenQuestions } = tools;

  const FrontMatter = z
    .object({
      id: artifactRef('PRD'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('prd'),
      type: z.literal(type),
      status: DocumentStatus,
      author: Author,
      created: Created,
      ...Approver,
      open_questions: z.number().int().min(0),
      derived_from: z.array(artifactRef('HLD', 'PRD')).min(1),
      related_adrs: z.array(artifactRef('ADR')),
      /**
       * The PRD that replaces this one. Written by the CLI when a replacement is
       * named; this PRD becomes deprecated when that one is approved. Empty until then.
       */
      superseded_by: artifactRef('PRD').nullable(),
    })
    .strict();

  const head = {
    overview: section(z.object({ what: Text, forWhom: Text, whyNow: Text })),
    problemStatement: section(
      z.object({
        problem: Text,
        whoIsAffected: Text,
        impactOfNotSolving: Text,
        evidence: list(z.object({ evidence: Text, source: Text })),
      }),
    ),
    goalsAndNonGoals: section(
      z.object({ goals: rows(z.object({ id: localId('G'), goal: Text })), nonGoals: list(Text) }),
    ),
    usersAndUseCases: section(rows(z.object({ user: Text, need: Text, useCase: Text }))),
  };

  const tail = {
    requirements: section(
      z.object({
        functional: rows(
          z.object({ id: localId('FR'), requirement: Text, priority: choice(PRIORITIES) }),
        ),
        nonFunctional: list(
          z.object({
            id: localId('NFR'),
            category: Text,
            requirement: Text,
            priority: choice(PRIORITIES),
          }),
        ),
      }),
    ),
    successMetrics: section(
      rows(z.object({ metric: Text, baseline: Text, target: Text, measuredBy: Text })),
    ),
    dependencies: section(
      list(z.object({ dependency: Text, type: Text, owner: Text, status: Text })),
    ),
    assumptionsAndConstraints: section(
      z.object({
        assumptions: list(Text),
        constraints: list(z.object({ constraint: Text, type: choice(CONSTRAINT_TYPES) })),
      }),
    ),
    risks: section(
      list(
        z.object({
          risk: Text,
          likelihood: choice(LEVELS),
          impact: choice(LEVELS),
          mitigation: Text,
        }),
      ),
    ),
    milestones: section(list(z.object({ milestone: Text, deliverable: Text, targetDate: Text }))),
    diagrams: section(
      z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
    ),
    openQuestions: section(OpenQuestions),
  };

  /** The whole PRD schema: the shared sections around the ones this type adds. */
  const document = <S extends z.ZodRawShape>(own: S) => {
    const sections = { ...head, ...own, ...tail };
    return z
      .object({
        frontMatter: FrontMatter,
        skeleton: skeletonOf(sections, SkeletonLine),
        sections: z.object(sections).strict(),
      })
      .strict()
      .superRefine((value, ctx) => {
        const doc = value as unknown as CommonPrd;
        const oq = doc.sections.openQuestions;
        if (doc.frontMatter.open_questions !== (filled(oq) ? oq.length : 0))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['frontMatter', 'open_questions'],
            message: 'must equal the number of rows in Open Questions',
          });
        const by = doc.frontMatter.superseded_by;
        if (by !== null && !['approved', 'deprecated'].includes(doc.frontMatter.status))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['frontMatter', 'superseded_by'],
            message: 'only an approved or deprecated PRD names a replacement',
          });
        const r = doc.sections.requirements;
        if (filled(r) && !unique([...r.functional, ...r.nonFunctional].map((x) => x.id)))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['sections', 'requirements'],
            message: 'requirement IDs must be unique',
          });
      });
  };

  return { ...tools, document };
};

/** Field -> heading of the sections every PRD starts with. */
export const PRD_HEAD_HEADINGS = {
  overview: 'Overview',
  problemStatement: 'Problem Statement',
  goalsAndNonGoals: 'Goals and Non-Goals',
  usersAndUseCases: 'Users and Use Cases',
} as const;

/** Field -> heading of the sections every PRD ends with. */
export const PRD_TAIL_HEADINGS = {
  requirements: 'Requirements',
  successMetrics: 'Success Metrics',
  dependencies: 'Dependencies',
  assumptionsAndConstraints: 'Assumptions and Constraints',
  risks: 'Risks',
  milestones: 'Milestones',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/** How the shared sections are laid out in the Markdown file. */
export const PRD_COMMON_LAYOUT: Layout = {
  overview: record(
    ['Item', 'Description'],
    ['What', 'what'],
    ['For whom', 'forWhom'],
    ['Why now', 'whyNow'],
  ),
  problemStatement: group(
    {
      node: fields([
        ['Problem', 'problem'],
        ['Who is affected', 'whoIsAffected'],
        ['Impact of not solving it', 'impactOfNotSolving'],
      ]),
    },
    sub(
      'Evidence',
      'evidence',
      tableOf(col('Evidence', 'evidence'), col('Source (data, research, feedback)', 'source')),
    ),
  ),
  goalsAndNonGoals: GOALS_AND_NON_GOALS,
  usersAndUseCases: tableOf(
    col('User / Persona', 'user'),
    col('Need', 'need'),
    col('Use case', 'useCase'),
  ),
  requirements: group(
    sub(
      'Functional Requirements',
      'functional',
      tableOf(id('ID', 'id', 'FR'), col('Requirement', 'requirement'), col('Priority', 'priority')),
    ),
    sub(
      'Non-Functional Requirements',
      'nonFunctional',
      tableOf(
        id('ID', 'id', 'NFR'),
        col('Category', 'category'),
        col('Requirement', 'requirement'),
        col('Priority', 'priority'),
      ),
    ),
  ),
  successMetrics: tableOf(
    col('Metric', 'metric'),
    col('Baseline', 'baseline'),
    col('Target', 'target'),
    col('How it is measured', 'measuredBy'),
  ),
  dependencies: tableOf(
    col('Dependency', 'dependency'),
    col('Type', 'type'),
    col('Owner', 'owner'),
    col('Status', 'status'),
  ),
  assumptionsAndConstraints: ASSUMPTIONS_AND_CONSTRAINTS,
  risks: RISKS,
  milestones: tableOf(
    col('Milestone', 'milestone'),
    col('Deliverable', 'deliverable'),
    col('Target date', 'targetDate'),
  ),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
};
