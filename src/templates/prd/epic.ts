import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { col, tableOf, type Layout } from '../layout.js';
import {
  PRD_COMMON_LAYOUT,
  PRD_HEAD_HEADINGS,
  PRD_TAIL_HEADINGS,
  prdBase,
  PRIORITIES,
} from './base.js';

export const prdEpic = (mode: Mode) => {
  const { Text, rows, choice, section, document } = prdBase(mode, 'epic');
  return document({
    epicBreakdown: section(
      rows(z.object({ id: Text, item: Text, description: Text, priority: choice(PRIORITIES) })),
    ),
    releasePlan: section(rows(z.object({ phase: Text, includedItems: Text, outcome: Text }))),
  });
};

export const PrdEpicDraft = prdEpic('draft');
export const PrdEpicComplete = prdEpic('complete');
export type PrdEpic = z.infer<typeof PrdEpicComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_EPIC_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  epicBreakdown: 'Epic Breakdown',
  releasePlan: 'Release Plan',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_EPIC_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  epicBreakdown: tableOf(
    col('ID', 'id'),
    col('Feature / Story', 'item'),
    col('Description', 'description'),
    col('Priority', 'priority'),
  ),
  releasePlan: tableOf(
    col('Phase / Release', 'phase'),
    col('Included items', 'includedItems'),
    col('Outcome', 'outcome'),
  ),
};
