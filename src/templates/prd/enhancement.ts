import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { bulletList, col, group, record, sub, tableOf, type Layout } from '../layout.js';
import { PRD_COMMON_LAYOUT, PRD_HEAD_HEADINGS, PRD_TAIL_HEADINGS, prdBase } from './base.js';

export const prdEnhancement = (mode: Mode) => {
  const { Text, rows, section, document } = prdBase(mode, 'enhancement');
  return document({
    currentState: section(
      z.object({
        howItWorksToday: rows(Text),
        limitations: rows(z.object({ limitation: Text, whoIsAffected: Text, evidence: Text })),
      }),
    ),
    proposedChanges: section(
      rows(z.object({ area: Text, currentBehavior: Text, proposedBehavior: Text })),
    ),
    impactOnExistingUsers: section(
      z.object({ backwardCompatibility: Text, migration: Text, communication: Text }),
    ),
  });
};

export const PrdEnhancementDraft = prdEnhancement('draft');
export const PrdEnhancementComplete = prdEnhancement('complete');
export type PrdEnhancement = z.infer<typeof PrdEnhancementComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_ENHANCEMENT_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  currentState: 'Current State',
  proposedChanges: 'Proposed Changes',
  impactOnExistingUsers: 'Impact on Existing Users',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_ENHANCEMENT_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  currentState: group(
    sub('How It Works Today', 'howItWorksToday', bulletList()),
    sub(
      'Limitations',
      'limitations',
      tableOf(
        col('Limitation', 'limitation'),
        col('Who is affected', 'whoIsAffected'),
        col('Evidence', 'evidence'),
      ),
    ),
  ),
  proposedChanges: tableOf(
    col('Area', 'area'),
    col('Current behavior', 'currentBehavior'),
    col('Proposed behavior', 'proposedBehavior'),
  ),
  impactOnExistingUsers: record(
    ['Aspect', 'Details'],
    ['Backward compatibility', 'backwardCompatibility'],
    ['Migration', 'migration'],
    ['Communication', 'communication'],
  ),
};
