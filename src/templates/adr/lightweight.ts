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
import { bulletList, col, diagrams, OPEN_QUESTIONS, tableOf, type Layout } from '../layout.js';

const C4_KINDS = ['C4Context', 'C4Container', 'C4Component'] as const;
const CONSEQUENCE_TYPES = ['positive', 'negative', 'neutral'] as const;

export const adrLightweight = (mode: Mode) => {
  const { Text, rows, list, choice, section, SkeletonLine, OpenQuestions } = kit(mode);
  const WeWill =
    mode === 'complete' ? z.string().regex(/^We will \S/, 'must start with "We will"') : z.string();

  const FrontMatter = z
    .object({
      id: artifactRef('ADR'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('adr'),
      type: z.literal('lightweight'),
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
      // 1. Context
      context: section(rows(Text)),
      // 2. Decision
      decision: section(rows(WeWill)),
      // 3. Consequences
      consequences: section(rows(z.object({ consequence: Text, type: choice(CONSEQUENCE_TYPES) }))),
      // 4. Diagrams
      diagrams: section(
        z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
      ),
      // 5. Open Questions
      openQuestions: section(OpenQuestions),
    })
    .strict();

  /** Same keys as Sections: one line per section, written before any section is expanded. */
  const Skeleton = z
    .object({
      context: SkeletonLine,
      decision: SkeletonLine,
      consequences: SkeletonLine,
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
    });
};

export const AdrLightweightDraft = adrLightweight('draft');
export const AdrLightweightComplete = adrLightweight('complete');
export type AdrLightweight = z.infer<typeof AdrLightweightComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const ADR_LIGHTWEIGHT_HEADINGS = {
  context: 'Context',
  decision: 'Decision',
  consequences: 'Consequences',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/** How each section is laid out in the Markdown file. */
export const ADR_LIGHTWEIGHT_LAYOUT: Layout = {
  context: bulletList(),
  decision: bulletList('We will '),
  consequences: tableOf(
    col('Consequence', 'consequence'),
    col('Type (positive / negative / neutral)', 'type'),
  ),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
};
