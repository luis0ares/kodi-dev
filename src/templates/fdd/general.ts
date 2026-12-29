import { z } from 'zod';
import type { Mode } from '../artifact.js';
import type { Layout } from '../layout.js';
import {
  FDD_COMMON_LAYOUT,
  FDD_HEAD_HEADINGS,
  FDD_MID_HEADINGS,
  FDD_TAIL_HEADINGS,
  fddBase,
  USE_CASES_LAYOUT,
  USER_INTERFACE_LAYOUT,
} from './base.js';

export const fddGeneral = (mode: Mode) => {
  const { useCases, userInterface, document } = fddBase(mode, 'general');
  return document({ useCases, userInterface });
};

export const FddGeneralDraft = fddGeneral('draft');
export const FddGeneralComplete = fddGeneral('complete');
export type FddGeneral = z.infer<typeof FddGeneralComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const FDD_GENERAL_HEADINGS = {
  ...FDD_HEAD_HEADINGS,
  useCases: 'Use Cases',
  ...FDD_MID_HEADINGS,
  userInterface: 'User Interface',
  ...FDD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const FDD_GENERAL_LAYOUT: Layout = {
  ...FDD_COMMON_LAYOUT,
  useCases: USE_CASES_LAYOUT,
  userInterface: USER_INTERFACE_LAYOUT,
};
