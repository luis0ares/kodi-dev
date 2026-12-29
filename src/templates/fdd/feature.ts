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

export const fddFeature = (mode: Mode) => {
  const { useCases, userInterface, document } = fddBase(mode, 'feature');
  return document({ useCases, userInterface });
};

export const FddFeatureDraft = fddFeature('draft');
export const FddFeatureComplete = fddFeature('complete');
export type FddFeature = z.infer<typeof FddFeatureComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const FDD_FEATURE_HEADINGS = {
  ...FDD_HEAD_HEADINGS,
  useCases: 'Use Cases',
  ...FDD_MID_HEADINGS,
  userInterface: 'User Interface',
  ...FDD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const FDD_FEATURE_LAYOUT: Layout = {
  ...FDD_COMMON_LAYOUT,
  useCases: USE_CASES_LAYOUT,
  userInterface: USER_INTERFACE_LAYOUT,
};
