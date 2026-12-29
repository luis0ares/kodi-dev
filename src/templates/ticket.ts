import {
  kit,
  artifactRef,
  localId,
  Slug,
  Author,
  Created,
  OTHER_DIAGRAMS,
  diagram,
  unique,
  filled,
} from './artifact.js';
import { z } from 'zod';
import {
  bulletList,
  col,
  diagrams,
  group,
  id,
  numbered,
  OPEN_QUESTIONS,
  optionalText,
  record,
  sub,
  subTaskStatus,
  tableOf,
  type Layout,
} from './layout.js';

const C4_KINDS = ['classDiagram'] as const;
const SUB_TASK_STATUSES = ['todo', 'in progress', 'done'] as const;

/** Where the board lives. It decides who holds the status of a ticket and of its sub tasks. */
export type Provider = 'local' | 'azure';

/**
 * A ticket has no draft: it is created whole, from a draft the planning already
 * approved, so it is always validated as complete.
 */
export const ticket = (provider: Provider) => {
  const { Text, rows, list, section, SkeletonLine, OpenQuestions } = kit('complete');
  const local = provider === 'local';
  /** With Azure DevOps, Boards holds every status and the local file carries none. */
  const absent = z.never().optional();
  const Status = local ? z.enum(['Pending', 'In progress', 'To review', 'Done']) : absent;
  const SubTaskStatus = local
    ? z.union([z.enum(SUB_TASK_STATUSES), z.object({ promotedTo: artifactRef('TASK') }).strict()])
    : absent;

  const FrontMatter = z
    .object({
      id: artifactRef('TASK'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('ticket'),
      type: z.literal('task'),
      status: Status,
      author: Author,
      created: Created,
      open_questions: z.number().int().min(0),
      derived_from: z.array(artifactRef('PRD', 'FDD')).min(1),
      related_adrs: z.array(artifactRef('ADR')),
      depends_on: z.array(artifactRef('TASK')),
    })
    .strict();

  const Sections = z
    .object({
      // 1. Description
      description: section(z.object({ what: Text, why: Text })),
      // 2. Scope
      scope: section(z.object({ inScope: rows(Text), outOfScope: list(Text) })),
      // 3. Acceptance Criteria
      acceptanceCriteria: section(rows(Text)),
      // 4. Sub Tasks
      subTasks: section(
        list(
          z.object({
            id: localId('ST'),
            subTask: Text,
            status: SubTaskStatus,
            notes: z.string().optional(),
          }),
        ),
      ),
      // 5. Technical Notes
      technicalNotes: section(list(Text)),
      // 6. Diagrams
      diagrams: section(
        z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
      ),
      // 7. Open Questions
      openQuestions: section(OpenQuestions),
    })
    .strict();

  /** Same keys as Sections: one line per section, written before any section is expanded. */
  const Skeleton = z
    .object({
      description: SkeletonLine,
      scope: SkeletonLine,
      acceptanceCriteria: SkeletonLine,
      subTasks: SkeletonLine,
      technicalNotes: SkeletonLine,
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
      const subTasks = doc.sections.subTasks;
      if (!filled(subTasks)) return;
      if (!unique(subTasks.map((x) => x.id)))
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['sections', 'subTasks'],
          message: 'sub task IDs must be unique',
        });
      for (const [i, t] of subTasks.entries())
        if (
          typeof t.status === 'object' &&
          !doc.frontMatter.depends_on.includes(t.status.promotedTo)
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['sections', 'subTasks', i, 'status'],
            message: 'a promoted sub task must be listed in depends_on',
          });
    });
};

export const LocalTicket = ticket('local');
export const AzureTicket = ticket('azure');
export type Ticket = z.infer<typeof LocalTicket> | z.infer<typeof AzureTicket>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const TICKET_HEADINGS = {
  description: 'Description',
  scope: 'Scope',
  acceptanceCriteria: 'Acceptance Criteria',
  subTasks: 'Sub Tasks',
  technicalNotes: 'Technical Notes',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/**
 * How each section is laid out in the Markdown file. With Azure DevOps the Sub Tasks
 * table has no Status column: Boards holds each sub task's status.
 */
export const ticketLayout = (provider: Provider): Layout => ({
  description: record(['Item', 'Description'], ['What', 'what'], ['Why', 'why']),
  scope: group(
    sub('In Scope', 'inScope', bulletList()),
    sub('Out of Scope', 'outOfScope', bulletList()),
  ),
  acceptanceCriteria: numbered('#', 'Criterion'),
  subTasks: tableOf(
    id('ID', 'id', 'ST'),
    col('Sub task', 'subTask'),
    ...(provider === 'local' ? [col('Status', 'status', subTaskStatus)] : []),
    col('Notes', 'notes', optionalText),
  ),
  technicalNotes: bulletList(),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
});
