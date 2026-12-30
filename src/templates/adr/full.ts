import {
  kit,
  artifactRef,
  Slug,
  Author,
  Created,
  Approver,
  DocumentStatus,
  OTHER_DIAGRAMS,
  diagram,
  filled,
  type Mode,
} from '../artifact.js';
import { z } from 'zod';
import {
  bulletList,
  col,
  diagrams,
  fields,
  group,
  index,
  namedHeading,
  OPEN_QUESTIONS,
  sub,
  tableOf,
  type Layout,
} from '../layout.js';

const C4_KINDS = ['C4Context', 'C4Container', 'C4Component'] as const;
const CONSEQUENCE_TYPES = ['positive', 'negative', 'neutral'] as const;
const ARGUMENT_TYPES = ['good', 'neutral', 'bad'] as const;
const REFERENCE_TYPES = ['related artifact', 'evidence', 'link'] as const;

export const adrFull = (mode: Mode) => {
  const { Text, rows, list, choice, section, SkeletonLine, OpenQuestions } = kit(mode);

  const FrontMatter = z
    .object({
      id: artifactRef('ADR'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('adr'),
      type: z.literal('full'),
      status: DocumentStatus,
      author: Author,
      created: Created,
      ...Approver,
      open_questions: z.number().int().min(0),
      derived_from: z.array(artifactRef('HLD', 'PRD', 'FDD')).min(1),
      superseded_by: artifactRef('ADR').nullable(),
    })
    .strict();

  const Sections = z
    .object({
      // 1. Context and Problem Statement
      contextAndProblemStatement: section(z.object({ context: rows(Text), question: Text })),
      // 2. Decision Drivers
      decisionDrivers: section(rows(Text)),
      // 3. Considered Options
      consideredOptions: section(rows(z.object({ option: Text, summary: Text }))),
      // 4. Decision Outcome
      decisionOutcome: section(
        z.object({
          chosenOption: Text,
          justification: Text,
          consequences: rows(z.object({ consequence: Text, type: choice(CONSEQUENCE_TYPES) })),
          confirmation: list(Text),
        }),
      ),
      // 5. Pros and Cons of the Options
      prosAndConsOfTheOptions: section(
        rows(
          z.object({
            option: Text,
            arguments: rows(z.object({ argument: Text, type: choice(ARGUMENT_TYPES) })),
          }),
        ),
      ),
      // 6. More Information
      moreInformation: section(
        z.object({
          references: list(
            z.object({ reference: Text, type: choice(REFERENCE_TYPES), description: Text }),
          ),
          revisitWhen: z.string().optional(),
        }),
      ),
      // 7. Diagrams
      diagrams: section(
        z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
      ),
      // 8. Open Questions
      openQuestions: section(OpenQuestions),
    })
    .strict();

  /** Same keys as Sections: one line per section, written before any section is expanded. */
  const Skeleton = z
    .object({
      contextAndProblemStatement: SkeletonLine,
      decisionDrivers: SkeletonLine,
      consideredOptions: SkeletonLine,
      decisionOutcome: SkeletonLine,
      prosAndConsOfTheOptions: SkeletonLine,
      moreInformation: SkeletonLine,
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
      if (
        doc.frontMatter.superseded_by !== null &&
        !['approved', 'deprecated'].includes(doc.frontMatter.status)
      )
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['frontMatter', 'superseded_by'],
          message: 'only an approved or deprecated ADR names a replacement',
        });
      const {
        consideredOptions: options,
        decisionOutcome: outcome,
        prosAndConsOfTheOptions: pros,
      } = doc.sections;
      if (!filled(options)) return;
      const names = options.map((x) => x.option);
      if (filled(outcome) && outcome.chosenOption !== '' && !names.includes(outcome.chosenOption))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sections', 'decisionOutcome', 'chosenOption'],
          message: 'must be one of the considered options',
        });
      if (
        mode === 'complete' &&
        filled(pros) &&
        pros.map((x) => x.option).join('\n') !== names.join('\n')
      )
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sections', 'prosAndConsOfTheOptions'],
          message: 'one block per considered option, in the same order',
        });
    });
};

export const AdrFullDraft = adrFull('draft');
export const AdrFullComplete = adrFull('complete');
export type AdrFull = z.infer<typeof AdrFullComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const ADR_FULL_HEADINGS = {
  contextAndProblemStatement: 'Context and Problem Statement',
  decisionDrivers: 'Decision Drivers',
  consideredOptions: 'Considered Options',
  decisionOutcome: 'Decision Outcome',
  prosAndConsOfTheOptions: 'Pros and Cons of the Options',
  moreInformation: 'More Information',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/** How each section is laid out in the Markdown file. */
export const ADR_FULL_LAYOUT: Layout = {
  contextAndProblemStatement: fields([['Question to answer', 'question']], 'context'),
  decisionDrivers: bulletList(),
  consideredOptions: tableOf(index('#'), col('Option', 'option'), col('Summary', 'summary')),
  decisionOutcome: group(
    {
      node: fields([
        ['Chosen option', 'chosenOption'],
        ['Justification', 'justification'],
      ]),
    },
    sub(
      'Consequences',
      'consequences',
      tableOf(
        col('Consequence', 'consequence'),
        col('Type (positive / negative / neutral)', 'type'),
      ),
    ),
    sub('Confirmation', 'confirmation', bulletList()),
  ),
  prosAndConsOfTheOptions: {
    kind: 'blocks',
    heading: namedHeading('option', '{option 1}'),
    body: group({
      field: 'arguments',
      node: tableOf(col('Argument', 'argument'), col('Type (good / neutral / bad)', 'type')),
    }),
  },
  moreInformation: group(
    {
      field: 'references',
      node: tableOf(
        col('Reference', 'reference'),
        col('Type (related artifact / evidence / link)', 'type'),
        col('Description', 'description'),
      ),
    },
    { node: fields([['Revisit when', 'revisitWhen']]) },
  ),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
};
