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
} from './artifact.js';
import { z } from 'zod';
import {
  addedCol,
  bulletList,
  col,
  diagrams,
  group,
  id,
  idList,
  numbered,
  OPEN_QUESTIONS,
  optionalText,
  record,
  sub,
  subTaskStatus,
  tableOf,
  workItemCell,
  type Layout,
} from './layout.js';
import type { Block } from './markdown.js';

const C4_KINDS = ['classDiagram'] as const;
export const TICKET_STATUSES = ['Pending', 'In progress', 'To review', 'Done'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const SUB_TASK_STATUSES = ['todo', 'in progress', 'done'] as const;
export type SubTaskStatus = (typeof SUB_TASK_STATUSES)[number];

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
  const Status = local ? z.enum(TICKET_STATUSES) : absent;
  const Promoted = z.object({ promotedTo: artifactRef('TASK') }).strict();
  const SubTaskStatus = local ? z.union([z.enum(SUB_TASK_STATUSES), Promoted]) : absent;
  /** With Azure DevOps a sub task names its child work item, or the ticket it was promoted to. */
  const SubTaskWorkItem = local ? absent : z.union([z.number().int().positive(), Promoted]);
  /**
   * What only Azure DevOps knows about the ticket. With an Azure board it names the
   * issue on Boards; on a local board the block exists only to record a pull request.
   */
  const Azure = local
    ? z
        .object({ pr: z.string().trim().min(1) })
        .strict()
        .optional()
    : z
        .object({
          work_item: z.number().int().positive(),
          pr: z.string().trim().min(1).optional(),
        })
        .strict();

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
      approved_by: local ? Approver.approved_by : absent,
      approved_at: local ? Approver.approved_at : absent,
      open_questions: z.number().int().min(0),
      derived_from: z.array(artifactRef('PRD', 'FDD')).min(1),
      related_adrs: z.array(artifactRef('ADR')),
      depends_on: z.array(artifactRef('TASK')),
      azure: Azure,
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
            /** Absent in a table written before the column existed. */
            dependsOn: z.array(localId('ST')).optional(),
            status: SubTaskStatus,
            workItem: SubTaskWorkItem,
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
      for (const [i, t] of subTasks.entries()) {
        const state = local ? t.status : t.workItem;
        if (
          typeof state === 'object' &&
          state !== null &&
          !doc.frontMatter.depends_on.includes(state.promotedTo)
        )
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['sections', 'subTasks', i, local ? 'status' : 'workItem'],
            message: 'a promoted sub task must be listed in depends_on',
          });
      }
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

const DEPENDS_ON = 'Depends on';
const OLD_SUB_TASK_COLUMNS = 4;

/** Whether the Sub Tasks section `blocks` holds a table with no "Depends on" column. */
export function isOldSubTaskTable(blocks: Block[] = []): boolean {
  const table = blocks.find((b) => b.type === 'table');
  return (
    table?.type === 'table' &&
    !table.header.includes(DEPENDS_ON) &&
    table.header.length === OLD_SUB_TASK_COLUMNS
  );
}

/**
 * How each section is laid out in the Markdown file. With Azure DevOps the Sub Tasks
 * table has no Status column: Boards holds each sub task's status, and the table names
 * the child work item that carries it. `old` leaves out the "Depends on" column.
 */
export const ticketLayout = (provider: Provider, old = false): Layout => ({
  description: record(['Item', 'Description'], ['What', 'what'], ['Why', 'why']),
  scope: group(
    sub('In Scope', 'inScope', bulletList()),
    sub('Out of Scope', 'outOfScope', bulletList()),
  ),
  acceptanceCriteria: numbered('#', 'Criterion'),
  subTasks: tableOf(
    id('ID', 'id', 'ST'),
    col('Sub task', 'subTask'),
    ...(old ? [] : [addedCol(DEPENDS_ON, 'dependsOn', idList)]),
    provider === 'local'
      ? col('Status', 'status', subTaskStatus)
      : col('Work item', 'workItem', workItemCell),
    col('Notes', 'notes', optionalText),
  ),
  technicalNotes: bulletList(),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
});
