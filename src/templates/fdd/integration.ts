import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { col, flag as yesNo, index, tableOf, unlessPlaceholder, type Layout } from '../layout.js';
import {
  FDD_COMMON_LAYOUT,
  FDD_HEAD_HEADINGS,
  FDD_MID_HEADINGS,
  FDD_TAIL_HEADINGS,
  fddBase,
} from './base.js';

export const fddIntegration = (mode: Mode) => {
  const { Text, rows, flag, section, document } = fddBase(mode, 'integration');
  return document({
    integrationFlows: section(
      rows(
        z.object({
          flow: Text,
          trigger: Text,
          source: Text,
          target: Text,
          frequency: Text,
          steps: rows(z.object({ system: Text, action: Text })),
        }),
      ),
    ),
    interfaceSpecification: section(
      rows(
        z.object({
          operation: Text,
          endpoint: Text,
          protocol: Text,
          format: Text,
          authentication: Text,
        }),
      ),
    ),
    dataMapping: section(
      rows(
        z.object({ sourceField: Text, targetField: Text, transformation: Text, required: flag }),
      ),
    ),
  });
};

export const FddIntegrationDraft = fddIntegration('draft');
export const FddIntegrationComplete = fddIntegration('complete');
export type FddIntegration = z.infer<typeof FddIntegrationComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const FDD_INTEGRATION_HEADINGS = {
  ...FDD_HEAD_HEADINGS,
  integrationFlows: 'Integration Flows',
  interfaceSpecification: 'Interface Specification',
  dataMapping: 'Data Mapping',
  ...FDD_MID_HEADINGS,
  ...FDD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const FDD_INTEGRATION_LAYOUT: Layout = {
  ...FDD_COMMON_LAYOUT,
  integrationFlows: {
    kind: 'rowBlocks',
    columns: [
      col('Flow', 'flow'),
      col('Trigger', 'trigger'),
      col('Source', 'source'),
      col('Target', 'target'),
      col('Frequency', 'frequency'),
    ],
    key: 'flow',
    field: 'steps',
    heading: { parse: (text) => unlessPlaceholder(text) || undefined, render: (key) => key },
    placeholderKey: '{flow name}',
    body: tableOf(index('Step'), col('System', 'system'), col('Action', 'action')),
  },
  interfaceSpecification: tableOf(
    col('Operation', 'operation'),
    col('Endpoint / Channel', 'endpoint'),
    col('Method / Protocol', 'protocol'),
    col('Format', 'format'),
    col('Authentication', 'authentication'),
  ),
  dataMapping: tableOf(
    col('Source field', 'sourceField'),
    col('Target field', 'targetField'),
    col('Transformation', 'transformation'),
    col('Required', 'required', yesNo),
  ),
};
