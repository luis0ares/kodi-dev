import { z } from 'zod';
import { localId, type Mode } from '../artifact.js';
import { col, group, id, index, sub, tableOf, type Layout } from '../layout.js';
import { PRD_COMMON_LAYOUT, PRD_HEAD_HEADINGS, PRD_TAIL_HEADINGS, prdBase } from './base.js';

export const prdFeature = (mode: Mode) => {
  const { Text, rows, list, section, document } = prdBase(mode, 'feature');
  return document({
    userStoriesAndAcceptanceCriteria: section(
      rows(
        z.object({
          id: localId('US'),
          asA: Text,
          iWant: Text,
          soThat: Text,
          acceptanceCriteria: rows(z.object({ given: Text, when: Text, then: Text })),
        }),
      ),
    ),
    userExperience: section(
      z.object({
        mainFlow: rows(z.object({ userAction: Text, systemResponse: Text })),
        designReferences: list(z.object({ reference: Text, link: Text })),
      }),
    ),
  });
};

export const PrdFeatureDraft = prdFeature('draft');
export const PrdFeatureComplete = prdFeature('complete');
export type PrdFeature = z.infer<typeof PrdFeatureComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const PRD_FEATURE_HEADINGS = {
  ...PRD_HEAD_HEADINGS,
  userStoriesAndAcceptanceCriteria: 'User Stories and Acceptance Criteria',
  userExperience: 'User Experience',
  ...PRD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const PRD_FEATURE_LAYOUT: Layout = {
  ...PRD_COMMON_LAYOUT,
  userStoriesAndAcceptanceCriteria: {
    kind: 'rowBlocks',
    columns: [
      id('ID', 'id', 'US'),
      col('As a (user)', 'asA'),
      col('I want (capability)', 'iWant'),
      col('So that (benefit)', 'soThat'),
    ],
    key: 'id',
    field: 'acceptanceCriteria',
    heading: {
      parse: (text) => /^(US-\d+) Acceptance Criteria$/.exec(text)?.[1],
      render: (key) => `${key} Acceptance Criteria`,
    },
    placeholderKey: 'US-01',
    body: tableOf(
      index('#'),
      col('Given (context)', 'given'),
      col('When (action)', 'when'),
      col('Then (expected result)', 'then'),
    ),
  },
  userExperience: group(
    sub(
      'Main Flow',
      'mainFlow',
      tableOf(
        index('Step'),
        col('User action', 'userAction'),
        col('System response', 'systemResponse'),
      ),
    ),
    sub(
      'Design References',
      'designReferences',
      tableOf(col('Reference', 'reference'), col('Link', 'link')),
    ),
  ),
};
