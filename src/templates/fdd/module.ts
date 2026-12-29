import { z } from 'zod';
import type { Mode } from '../artifact.js';
import { col, group, index, namedHeading, tableOf, type Layout } from '../layout.js';
import {
  DIRECTIONS,
  FDD_COMMON_LAYOUT,
  FDD_HEAD_HEADINGS,
  FDD_MID_HEADINGS,
  FDD_TAIL_HEADINGS,
  fddBase,
  INTERFACES_TABLE,
  USER_INTERFACE_LAYOUT,
} from './base.js';

export const fddModule = (mode: Mode) => {
  const { Text, rows, list, choice, section, userInterface, document } = fddBase(mode, 'module');
  return document({
    functionalDecomposition: section(
      rows(z.object({ function: Text, description: Text, relatedRequirements: Text })),
    ),
    processFlows: section(
      rows(
        z.object({
          name: Text,
          steps: rows(z.object({ actor: Text, action: Text, result: Text })),
        }),
      ),
    ),
    interfacesWithOtherModules: section(
      list(z.object({ counterpart: Text, direction: choice(DIRECTIONS), exchanged: Text })),
    ),
    userInterface,
  });
};

export const FddModuleDraft = fddModule('draft');
export const FddModuleComplete = fddModule('complete');
export type FddModule = z.infer<typeof FddModuleComplete>;

/** Field -> heading, in render order. The renderer and the parser both walk this list. */
export const FDD_MODULE_HEADINGS = {
  ...FDD_HEAD_HEADINGS,
  functionalDecomposition: 'Functional Decomposition',
  processFlows: 'Process Flows',
  interfacesWithOtherModules: 'Interfaces with Other Modules',
  ...FDD_MID_HEADINGS,
  userInterface: 'User Interface',
  ...FDD_TAIL_HEADINGS,
} as const;

/** How each section is laid out in the Markdown file. */
export const FDD_MODULE_LAYOUT: Layout = {
  ...FDD_COMMON_LAYOUT,
  functionalDecomposition: tableOf(
    col('Function', 'function'),
    col('Description', 'description'),
    col('Related requirements', 'relatedRequirements'),
  ),
  processFlows: {
    kind: 'blocks',
    heading: namedHeading('name', '{process name}'),
    body: group({
      field: 'steps',
      node: tableOf(
        index('Step'),
        col('Actor', 'actor'),
        col('Action', 'action'),
        col('Result', 'result'),
      ),
    }),
  },
  interfacesWithOtherModules: INTERFACES_TABLE,
  userInterface: USER_INTERFACE_LAYOUT,
};
