import {
  kit,
  artifactRef,
  localId,
  Slug,
  Author,
  Created,
  Approver,
  OTHER_DIAGRAMS,
  diagram,
  unique,
  filled,
  type Mode,
} from './artifact.js';
import { z } from 'zod';
import {
  ASSUMPTIONS_AND_CONSTRAINTS,
  bulletList,
  col,
  diagrams,
  flag as yesNo,
  GOALS_AND_NON_GOALS,
  group,
  OPEN_QUESTIONS,
  optionalText,
  record,
  RISKS,
  sub,
  tableOf,
  type Layout,
} from './layout.js';

const C4_KINDS = ['C4Context', 'C4Container'] as const;
const LEVELS = ['Low', 'Medium', 'High'] as const;
const CONSTRAINT_TYPES = ['budget', 'time', 'technical', 'legal'] as const;
const ORIGINS = ['new', 'existing'] as const;
const DEPENDENCY_TYPES = ['system', 'service', 'team'] as const;
const DERIVED_KINDS = ['prd', 'adr', 'fdd'] as const;

export const hld = (mode: Mode) => {
  const { Text, rows, list, choice, flag, section, SkeletonLine, OpenQuestions } = kit(mode);

  const FrontMatter = z
    .object({
      id: artifactRef('HLD'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('hld'),
      type: z.enum(['feature', 'module']),
      status: z.enum(['draft', 'approved']),
      author: Author,
      created: Created,
      ...Approver,
      open_questions: z.number().int().min(0),
    })
    .strict();

  const Sections = z
    .object({
      // 1. Overview
      overview: section(z.object({ what: Text, forWhom: Text, why: Text })),
      // 2. Background and Problem
      backgroundAndProblem: section(rows(Text)),
      // 3. Goals and Non-Goals
      goalsAndNonGoals: section(
        z.object({ goals: rows(z.object({ id: localId('G'), goal: Text })), nonGoals: list(Text) }),
      ),
      // 4. Proposed Solution
      proposedSolution: section(rows(z.object({ capability: Text, description: Text }))),
      // 5. High-Level Architecture
      highLevelArchitecture: section(
        z.object({
          components: rows(
            z.object({ component: Text, responsibility: Text, origin: choice(ORIGINS) }),
          ),
          interactions: list(z.object({ from: Text, to: Text, exchanged: Text })),
        }),
      ),
      // 6. External Dependencies and Integrations
      externalDependenciesAndIntegrations: section(
        list(z.object({ dependency: Text, type: choice(DEPENDENCY_TYPES), purpose: Text })),
      ),
      // 7. Key Decisions
      keyDecisions: section(list(z.object({ decision: Text, options: Text, needsAdr: flag }))),
      // 8. Non-Functional Considerations
      nonFunctionalConsiderations: section(list(z.object({ category: Text, consideration: Text }))),
      // 9. Assumptions and Constraints
      assumptionsAndConstraints: section(
        z.object({
          assumptions: list(Text),
          constraints: list(z.object({ constraint: Text, type: choice(CONSTRAINT_TYPES) })),
        }),
      ),
      // 10. Risks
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
      // 11. Derived Artifacts
      derivedArtifacts: section(
        list(
          z.object({
            artifact: choice(DERIVED_KINDS),
            type: Text,
            name: Text,
            id: artifactRef('PRD', 'ADR', 'FDD').optional(),
          }),
        ),
      ),
      // 12. Diagrams
      diagrams: section(
        z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
      ),
      // 13. Open Questions
      openQuestions: section(OpenQuestions),
    })
    .strict();

  /** Same keys as Sections: one line per section, written before any section is expanded. */
  const Skeleton = z
    .object({
      overview: SkeletonLine,
      backgroundAndProblem: SkeletonLine,
      goalsAndNonGoals: SkeletonLine,
      proposedSolution: SkeletonLine,
      highLevelArchitecture: SkeletonLine,
      externalDependenciesAndIntegrations: SkeletonLine,
      keyDecisions: SkeletonLine,
      nonFunctionalConsiderations: SkeletonLine,
      assumptionsAndConstraints: SkeletonLine,
      risks: SkeletonLine,
      derivedArtifacts: SkeletonLine,
      diagrams: SkeletonLine,
      openQuestions: SkeletonLine,
    })
    .strict();

  return z
    .object({ frontMatter: FrontMatter, skeleton: Skeleton, sections: Sections })
    .strict()
    .superRefine((doc, ctx) => {
      const oq = doc.sections.openQuestions;
      if (doc.frontMatter.open_questions !== (filled(oq) ? oq.length : 0))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['frontMatter', 'open_questions'],
          message: 'must equal the number of rows in Open Questions',
        });
      const g = doc.sections.goalsAndNonGoals;
      if (filled(g) && !unique(g.goals.map((r) => r.id)))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sections', 'goalsAndNonGoals', 'goals'],
          message: 'goal IDs must be unique',
        });
    });
};

export const HldDraft = hld('draft');
export const HldComplete = hld('complete');
export type Hld = z.infer<typeof HldComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const HLD_HEADINGS = {
  overview: 'Overview',
  backgroundAndProblem: 'Background and Problem',
  goalsAndNonGoals: 'Goals and Non-Goals',
  proposedSolution: 'Proposed Solution',
  highLevelArchitecture: 'High-Level Architecture',
  externalDependenciesAndIntegrations: 'External Dependencies and Integrations',
  keyDecisions: 'Key Decisions',
  nonFunctionalConsiderations: 'Non-Functional Considerations',
  assumptionsAndConstraints: 'Assumptions and Constraints',
  risks: 'Risks',
  derivedArtifacts: 'Derived Artifacts',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/** How each section is laid out in the Markdown file. */
export const HLD_LAYOUT: Layout = {
  overview: record(
    ['Item', 'Description'],
    ['What', 'what'],
    ['For whom', 'forWhom'],
    ['Why', 'why'],
  ),
  backgroundAndProblem: bulletList(),
  goalsAndNonGoals: GOALS_AND_NON_GOALS,
  proposedSolution: tableOf(col('Capability', 'capability'), col('Description', 'description')),
  highLevelArchitecture: group(
    sub(
      'Components',
      'components',
      tableOf(
        col('Component', 'component'),
        col('Responsibility', 'responsibility'),
        col('New or existing', 'origin'),
      ),
    ),
    sub(
      'Interactions',
      'interactions',
      tableOf(col('From', 'from'), col('To', 'to'), col('What is exchanged', 'exchanged')),
    ),
  ),
  externalDependenciesAndIntegrations: tableOf(
    col('Dependency', 'dependency'),
    col('Type (system / service / team)', 'type'),
    col('Purpose', 'purpose'),
  ),
  keyDecisions: tableOf(
    col('Decision', 'decision'),
    col('Options', 'options'),
    col('Needs ADR (yes / no)', 'needsAdr', yesNo),
  ),
  nonFunctionalConsiderations: tableOf(
    col('Category', 'category'),
    col('Consideration', 'consideration'),
  ),
  assumptionsAndConstraints: ASSUMPTIONS_AND_CONSTRAINTS,
  risks: RISKS,
  derivedArtifacts: tableOf(
    col('Artifact (prd / adr / fdd)', 'artifact'),
    col('Type', 'type'),
    col('Name', 'name'),
    col('ID', 'id', optionalText),
  ),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
};
