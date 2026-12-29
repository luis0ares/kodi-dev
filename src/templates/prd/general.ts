import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { type Layout } from '../layout.js';
import { PRD_COMMON_LAYOUT, PRD_HEAD_HEADINGS, PRD_TAIL_HEADINGS, prdBase } from './base.js';

export const prdGeneral = (mode: Mode) => {
  const { document } = prdBase(mode, 'general');
  return document({});
};

export const PrdGeneralDraft = prdGeneral('draft');
export const PrdGeneralComplete = prdGeneral('complete');
export type PrdGeneral = z.infer<typeof PrdGeneralComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_GENERAL_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_GENERAL_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
};
