import type { z } from 'zod';
import { APPROVER_FIELDS, OPTIONAL_LINK_FIELDS, type Mode } from './artifact.js';
import { ADR_FULL_HEADINGS, ADR_FULL_LAYOUT, adrFull } from './adr/full.js';
import {
  ADR_LIGHTWEIGHT_HEADINGS,
  ADR_LIGHTWEIGHT_LAYOUT,
  adrLightweight,
} from './adr/lightweight.js';
import { FDD_FEATURE_HEADINGS, FDD_FEATURE_LAYOUT, fddFeature } from './fdd/feature.js';
import { FDD_GENERAL_HEADINGS, FDD_GENERAL_LAYOUT, fddGeneral } from './fdd/general.js';
import {
  FDD_INTEGRATION_HEADINGS,
  FDD_INTEGRATION_LAYOUT,
  fddIntegration,
} from './fdd/integration.js';
import { FDD_MODULE_HEADINGS, FDD_MODULE_LAYOUT, fddModule } from './fdd/module.js';
import { hld, HLD_HEADINGS, HLD_LAYOUT } from './hld.js';
import type { Layout } from './layout.js';
import {
  PRD_ENHANCEMENT_HEADINGS,
  PRD_ENHANCEMENT_LAYOUT,
  prdEnhancement,
} from './prd/enhancement.js';
import { PRD_EPIC_HEADINGS, PRD_EPIC_LAYOUT, prdEpic } from './prd/epic.js';
import { PRD_FEATURE_HEADINGS, PRD_FEATURE_LAYOUT, prdFeature } from './prd/feature.js';
import { PRD_GENERAL_HEADINGS, PRD_GENERAL_LAYOUT, prdGeneral } from './prd/general.js';
import {
  PRD_INTEGRATION_HEADINGS,
  PRD_INTEGRATION_LAYOUT,
  prdIntegration,
} from './prd/integration.js';
import { PRD_MODULE_HEADINGS, PRD_MODULE_LAYOUT, prdModule } from './prd/module.js';
import { PRD_PRODUCT_HEADINGS, PRD_PRODUCT_LAYOUT, prdProduct } from './prd/product.js';
import { ticket, TICKET_HEADINGS, ticketLayout, type Provider } from './ticket.js';

export const ARTIFACTS = ['hld', 'prd', 'fdd', 'adr', 'ticket'] as const;
export type Artifact = (typeof ARTIFACTS)[number];

/** Everything the CLI needs to scaffold, read, write and validate one artifact type. */
export interface TemplateDef {
  artifact: Artifact;
  type: string;
  /** The template file, relative to the packaged `templates` folder. */
  template: string;
  /** Section field -> heading, in document order. */
  headings: Record<string, string>;
  layout: Layout;
  /** The front matter fields, in the order the file writes them. */
  frontMatterFields: string[];
  /** The front matter fields a file may leave out. */
  optionalFrontMatterFields?: string[];
  /** The schema a document in `mode` must satisfy. */
  schema(mode: Mode): z.ZodTypeAny;
}

const COMMON_FIELDS = [
  'id',
  'slug',
  'name',
  'artifact',
  'type',
  'status',
  'author',
  'created',
  'approved_by',
  'approved_at',
  'open_questions',
];
const LINKED_FIELDS = [...COMMON_FIELDS, 'derived_from', 'related_adrs'];
const REPLACEMENT_FIELDS = ['superseded_by', ...OPTIONAL_LINK_FIELDS];
const ADR_FIELDS = [...COMMON_FIELDS, 'derived_from', ...REPLACEMENT_FIELDS];
const REPLACEABLE_FIELDS = [...LINKED_FIELDS, ...REPLACEMENT_FIELDS];

type Entry = Omit<TemplateDef, 'artifact' | 'type' | 'template' | 'frontMatterFields'>;

const DOCUMENTS: Record<Exclude<Artifact, 'ticket'>, Record<string, Entry>> = {
  hld: {
    feature: { headings: HLD_HEADINGS, layout: HLD_LAYOUT, schema: hld },
    module: { headings: HLD_HEADINGS, layout: HLD_LAYOUT, schema: hld },
  },
  prd: {
    feature: { headings: PRD_FEATURE_HEADINGS, layout: PRD_FEATURE_LAYOUT, schema: prdFeature },
    module: { headings: PRD_MODULE_HEADINGS, layout: PRD_MODULE_LAYOUT, schema: prdModule },
    epic: { headings: PRD_EPIC_HEADINGS, layout: PRD_EPIC_LAYOUT, schema: prdEpic },
    product: { headings: PRD_PRODUCT_HEADINGS, layout: PRD_PRODUCT_LAYOUT, schema: prdProduct },
    enhancement: {
      headings: PRD_ENHANCEMENT_HEADINGS,
      layout: PRD_ENHANCEMENT_LAYOUT,
      schema: prdEnhancement,
    },
    integration: {
      headings: PRD_INTEGRATION_HEADINGS,
      layout: PRD_INTEGRATION_LAYOUT,
      schema: prdIntegration,
    },
    general: { headings: PRD_GENERAL_HEADINGS, layout: PRD_GENERAL_LAYOUT, schema: prdGeneral },
  },
  fdd: {
    feature: { headings: FDD_FEATURE_HEADINGS, layout: FDD_FEATURE_LAYOUT, schema: fddFeature },
    module: { headings: FDD_MODULE_HEADINGS, layout: FDD_MODULE_LAYOUT, schema: fddModule },
    integration: {
      headings: FDD_INTEGRATION_HEADINGS,
      layout: FDD_INTEGRATION_LAYOUT,
      schema: fddIntegration,
    },
    general: { headings: FDD_GENERAL_HEADINGS, layout: FDD_GENERAL_LAYOUT, schema: fddGeneral },
  },
  adr: {
    full: { headings: ADR_FULL_HEADINGS, layout: ADR_FULL_LAYOUT, schema: adrFull },
    lightweight: {
      headings: ADR_LIGHTWEIGHT_HEADINGS,
      layout: ADR_LIGHTWEIGHT_LAYOUT,
      schema: adrLightweight,
    },
  },
};

const FRONT_MATTER_FIELDS: Record<Exclude<Artifact, 'ticket'>, string[]> = {
  hld: COMMON_FIELDS,
  prd: REPLACEABLE_FIELDS,
  fdd: REPLACEABLE_FIELDS,
  adr: ADR_FIELDS,
};

/** The types each kind of artifact comes in. */
export function typesOf(artifact: Artifact): string[] {
  return artifact === 'ticket' ? ['task'] : Object.keys(DOCUMENTS[artifact]);
}

/**
 * The definition of one artifact type. A ticket's depends on the board provider:
 * with Azure DevOps the file carries no status, so its fields and layout differ.
 */
export function templateDef(
  artifact: Artifact,
  type: string,
  provider: Provider = 'local',
): TemplateDef {
  if (artifact === 'ticket') {
    if (type !== 'task') throw new Error(`a ticket has no type "${type}": use task`);
    return {
      artifact,
      type,
      template: 'tickets/task.md',
      headings: TICKET_HEADINGS,
      layout: ticketLayout(provider),
      // With Azure DevOps the file records neither the status nor who approved it.
      frontMatterFields: [
        ...LINKED_FIELDS.filter(
          (f) => provider === 'local' || (f !== 'status' && !APPROVER_FIELDS.includes(f)),
        ),
        'depends_on',
        'azure',
      ],
      // On a local board the block is there only once a pull request is recorded.
      optionalFrontMatterFields: provider === 'local' ? [...APPROVER_FIELDS, 'azure'] : [],
      schema: () => ticket(provider),
    };
  }
  const entry = DOCUMENTS[artifact][type];
  if (!entry) {
    throw new Error(
      `${artifact.toUpperCase()} has no type "${type}": use one of ${typesOf(artifact).join(', ')}`,
    );
  }
  return {
    artifact,
    type,
    // Both HLD types share one template file.
    template: artifact === 'hld' ? 'hld/hld.md' : `${artifact}/${type}.md`,
    frontMatterFields: FRONT_MATTER_FIELDS[artifact],
    // Each is there only once a command has something to write in it.
    optionalFrontMatterFields:
      artifact === 'hld' ? APPROVER_FIELDS : [...APPROVER_FIELDS, ...OPTIONAL_LINK_FIELDS],
    ...entry,
  };
}

/** Every artifact type that has a template, in a stable order. */
export function allTemplateDefs(provider: Provider = 'local'): TemplateDef[] {
  return ARTIFACTS.flatMap((a) => typesOf(a).map((t) => templateDef(a, t, provider)));
}
