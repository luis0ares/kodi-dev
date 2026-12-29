import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { col, record, tableOf, type Layout } from '../layout.js';
import {
  PRD_COMMON_LAYOUT,
  PRD_HEAD_HEADINGS,
  PRD_TAIL_HEADINGS,
  prdBase,
  PRIORITIES,
} from './base.js';

export const prdProduct = (mode: Mode) => {
  const { Text, rows, list, choice, section, document } = prdBase(mode, 'product');
  return document({
    productVision: section(
      z.object({ visionStatement: Text, targetUsers: Text, keyBenefit: Text }),
    ),
    targetMarket: section(
      rows(z.object({ segment: Text, persona: Text, keyCharacteristics: Text })),
    ),
    competitiveLandscape: section(
      list(
        z.object({ alternative: Text, strengths: Text, weaknesses: Text, differentiation: Text }),
      ),
    ),
    keyFeatures: section(
      rows(z.object({ feature: Text, description: Text, priority: choice(PRIORITIES) })),
    ),
  });
};

export const PrdProductDraft = prdProduct('draft');
export const PrdProductComplete = prdProduct('complete');
export type PrdProduct = z.infer<typeof PrdProductComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_PRODUCT_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  productVision: 'Product Vision',
  targetMarket: 'Target Market',
  competitiveLandscape: 'Competitive Landscape',
  keyFeatures: 'Key Features',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_PRODUCT_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  productVision: record(
    ['Item', 'Description'],
    ['Vision statement', 'visionStatement'],
    ['Target users', 'targetUsers'],
    ['Key benefit', 'keyBenefit'],
  ),
  targetMarket: tableOf(
    col('Segment', 'segment'),
    col('Persona', 'persona'),
    col('Key characteristics', 'keyCharacteristics'),
  ),
  competitiveLandscape: tableOf(
    col('Alternative', 'alternative'),
    col('Strengths', 'strengths'),
    col('Weaknesses', 'weaknesses'),
    col('Our differentiation', 'differentiation'),
  ),
  keyFeatures: tableOf(
    col('Feature', 'feature'),
    col('Description', 'description'),
    col('Priority', 'priority'),
  ),
};
