import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { bulletList, col, group, sub, tableOf, type Layout } from '../layout.js';
import {
  PRD_COMMON_LAYOUT,
  PRD_HEAD_HEADINGS,
  PRD_TAIL_HEADINGS,
  prdBase,
  PRIORITIES,
} from './base.js';

const DIRECTIONS = ['consumes', 'provides'] as const;

export const prdModule = (mode: Mode) => {
  const { Text, rows, list, choice, section, document } = prdBase(mode, 'module');
  return document({
    moduleCapabilities: section(
      rows(z.object({ capability: Text, description: Text, priority: choice(PRIORITIES) })),
    ),
    moduleBoundariesAndInterfaces: section(
      z.object({
        responsibilities: rows(Text),
        interfaces: list(
          z.object({ counterpart: Text, direction: choice(DIRECTIONS), exchanged: Text }),
        ),
      }),
    ),
  });
};

export const PrdModuleDraft = prdModule('draft');
export const PrdModuleComplete = prdModule('complete');
export type PrdModule = z.infer<typeof PrdModuleComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_MODULE_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  moduleCapabilities: 'Module Capabilities',
  moduleBoundariesAndInterfaces: 'Module Boundaries and Interfaces',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_MODULE_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  moduleCapabilities: tableOf(
    col('Capability', 'capability'),
    col('Description', 'description'),
    col('Priority', 'priority'),
  ),
  moduleBoundariesAndInterfaces: group(
    sub('Responsibilities', 'responsibilities', bulletList()),
    sub(
      'Interfaces',
      'interfaces',
      tableOf(
        col('Module / System', 'counterpart'),
        col('Direction (consumes / provides)', 'direction'),
        col('What is exchanged', 'exchanged'),
      ),
    ),
  ),
};
