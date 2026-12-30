import { z } from 'zod';
import {
  kit,
  artifactRef,
  localId,
  Slug,
  Author,
  Created,
  Approver,
  DocumentStatus,
  OTHER_DIAGRAMS,
  diagram,
  unique,
  filled,
  skeletonOf,
  type Mode,
} from '../artifact.js';
import {
  bulletList,
  col,
  diagrams,
  fields,
  flag as yesNo,
  group,
  id,
  index,
  integer,
  OPEN_QUESTIONS,
  optionalText,
  record,
  sub,
  tableOf,
  unlessPlaceholder,
  type Layout,
  type Node,
} from '../layout.js';

export const FDD_TYPES = ['feature', 'module', 'integration', 'general'] as const;
export type FddType = (typeof FDD_TYPES)[number];

const C4_KINDS = ['C4Component'] as const;
const ACTOR_TYPES = ['user', 'system'] as const;
const FLOW_TYPES = ['alternative', 'exception'] as const;
export const DIRECTIONS = ['consumes', 'provides'] as const;

/** What the rules below read from any FDD, whatever sections its type adds. */
interface CommonFdd {
  frontMatter: { open_questions: number; status: string; superseded_by: string | null };
  sections: Record<
    'openQuestions' | 'functionalRequirements' | 'businessRules' | 'nonFunctionalRequirements',
    Array<{ id: string }> | { notApplicable: string }
  >;
}

/**
 * What every FDD type shares: the front matter, the common sections, the two
 * sections several types reuse (use cases and user interface) and the rules that
 * hold for all of them. `document` takes the type's own sections and returns the
 * whole schema.
 */
export const fddBase = <T extends FddType>(mode: Mode, type: T) => {
  const tools = kit(mode);
  const { Text, rows, list, choice, flag, section, SkeletonLine, OpenQuestions } = tools;

  const FrontMatter = z
    .object({
      id: artifactRef('FDD'),
      slug: Slug,
      name: z.string().trim().min(3),
      artifact: z.literal('fdd'),
      type: z.literal(type),
      status: DocumentStatus,
      author: Author,
      created: Created,
      ...Approver,
      open_questions: z.number().int().min(0),
      derived_from: z.array(artifactRef('PRD')).min(1),
      related_adrs: z.array(artifactRef('ADR')),
      /**
       * The FDD that replaces this one. Written by the CLI when a replacement is
       * named; this FDD becomes deprecated when that one is approved. Empty until then.
       */
      superseded_by: artifactRef('FDD').nullable(),
    })
    .strict();

  const common = {
    overview: section(z.object({ what: Text, purpose: Text })),
    scope: section(z.object({ inScope: rows(Text), outOfScope: list(Text) })),
    references: section(list(z.object({ reference: Text, description: Text }))),
    actors: section(rows(z.object({ actor: Text, type: choice(ACTOR_TYPES), description: Text }))),
    functionalRequirements: section(
      rows(z.object({ id: localId('FR'), requirement: Text, source: z.string().optional() })),
    ),
    businessRules: section(list(z.object({ id: localId('BR'), rule: Text }))),
    dataRequirements: section(
      list(z.object({ entity: Text, field: Text, type: Text, required: flag, validation: Text })),
    ),
    errorHandling: section(
      list(z.object({ condition: Text, systemResponse: Text, message: Text })),
    ),
    nonFunctionalRequirements: section(
      list(z.object({ id: localId('NFR'), category: Text, requirement: Text })),
    ),
    assumptionsAndDependencies: section(
      z.object({
        assumptions: list(Text),
        dependencies: list(z.object({ dependency: Text, owner: Text })),
      }),
    ),
    diagrams: section(
      z.object({ c4: list(diagram(C4_KINDS)), other: list(diagram(OTHER_DIAGRAMS)) }),
    ),
    openQuestions: section(OpenQuestions),
  };

  /** One block per use case: who acts, the main flow, and the flows that leave it. */
  const useCases = section(
    rows(
      z.object({
        id: localId('UC'),
        name: Text,
        actor: Text,
        preconditions: Text,
        postconditions: Text,
        mainFlow: rows(z.object({ actorAction: Text, systemResponse: Text })),
        otherFlows: list(
          z.object({
            id: localId('AF'),
            type: choice(FLOW_TYPES),
            atStep: z.number().int().positive(),
            condition: Text,
            whatHappens: Text,
          }),
        ),
      }),
    ),
  );

  const userInterface = section(
    z.object({
      elements: rows(z.object({ screen: Text, element: Text, behavior: Text })),
      designReferences: list(z.object({ reference: Text, link: Text })),
    }),
  );

  /** The whole FDD schema: the common sections plus the ones this type adds. */
  const document = <S extends z.ZodRawShape>(own: S) => {
    const sections = { ...common, ...own };
    return z
      .object({
        frontMatter: FrontMatter,
        skeleton: skeletonOf(sections, SkeletonLine),
        sections: z.object(sections).strict(),
      })
      .strict()
      .superRefine((value, ctx) => {
        const doc = value as unknown as CommonFdd;
        const oq = doc.sections.openQuestions;
        if (doc.frontMatter.open_questions !== (filled(oq) ? oq.length : 0))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['frontMatter', 'open_questions'],
            message: 'must equal the number of rows in Open Questions',
          });
        const by = doc.frontMatter.superseded_by;
        if (by !== null && !['approved', 'deprecated'].includes(doc.frontMatter.status))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['frontMatter', 'superseded_by'],
            message: 'only an approved or deprecated FDD names a replacement',
          });
        const {
          functionalRequirements: fr,
          businessRules: br,
          nonFunctionalRequirements: nfr,
        } = doc.sections;
        const ids = [fr, br, nfr].flatMap((s) => (filled(s) ? s.map((x) => x.id) : []));
        if (!unique(ids))
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['sections'],
            message: 'FR, BR and NFR IDs must be unique',
          });
      });
  };

  return { ...tools, useCases, userInterface, document };
};

/** Field -> heading of the sections every FDD starts with. */
export const FDD_HEAD_HEADINGS = {
  overview: 'Overview',
  scope: 'Scope',
  references: 'References',
  actors: 'Actors',
  functionalRequirements: 'Functional Requirements',
} as const;

/** Field -> heading of the two sections every FDD has after its type's own. */
export const FDD_MID_HEADINGS = {
  businessRules: 'Business Rules',
  dataRequirements: 'Data Requirements',
} as const;

/** Field -> heading of the sections every FDD ends with. */
export const FDD_TAIL_HEADINGS = {
  errorHandling: 'Error Handling',
  nonFunctionalRequirements: 'Non-Functional Requirements',
  assumptionsAndDependencies: 'Assumptions and Dependencies',
  diagrams: 'Diagrams',
  openQuestions: 'Open Questions',
} as const;

/** How the common sections are laid out in the Markdown file. */
export const FDD_COMMON_LAYOUT: Layout = {
  overview: record(['Item', 'Description'], ['What', 'what'], ['Purpose', 'purpose']),
  scope: group(
    sub('In Scope', 'inScope', bulletList()),
    sub('Out of Scope', 'outOfScope', bulletList()),
  ),
  references: tableOf(col('Reference', 'reference'), col('Description', 'description')),
  actors: tableOf(
    col('Actor', 'actor'),
    col('Type (user / system)', 'type'),
    col('Description', 'description'),
  ),
  functionalRequirements: tableOf(
    id('ID', 'id', 'FR'),
    col('Requirement', 'requirement'),
    col('Source', 'source', optionalText),
  ),
  businessRules: tableOf(id('ID', 'id', 'BR'), col('Rule', 'rule')),
  dataRequirements: tableOf(
    col('Entity', 'entity'),
    col('Field', 'field'),
    col('Type', 'type'),
    col('Required', 'required', yesNo),
    col('Validation', 'validation'),
  ),
  errorHandling: tableOf(
    col('Condition', 'condition'),
    col('System response', 'systemResponse'),
    col('Message', 'message'),
  ),
  nonFunctionalRequirements: tableOf(
    id('ID', 'id', 'NFR'),
    col('Category', 'category'),
    col('Requirement', 'requirement'),
  ),
  assumptionsAndDependencies: group(
    sub('Assumptions', 'assumptions', bulletList()),
    sub(
      'Dependencies',
      'dependencies',
      tableOf(col('Dependency', 'dependency'), col('Owner', 'owner')),
    ),
  ),
  diagrams: diagrams(C4_KINDS),
  openQuestions: OPEN_QUESTIONS,
};

/** `### UC-01: name`, then the actor and conditions, the main flow and the other flows. */
export const USE_CASES_LAYOUT: Node = {
  kind: 'blocks',
  heading: {
    idField: 'id',
    parse: (text) => {
      const m = /^(UC-\d+):\s*(.*)$/.exec(text);
      return m ? { id: m[1], name: unlessPlaceholder(m[2]) } : undefined;
    },
    render: (item) =>
      `${typeof item.id === 'string' && item.id ? item.id : 'UC-01'}: ` +
      `${typeof item.name === 'string' && item.name ? item.name : '{use case name}'}`,
  },
  body: group(
    {
      node: fields([
        ['Actor', 'actor'],
        ['Preconditions', 'preconditions'],
        ['Postconditions', 'postconditions'],
      ]),
    },
    {
      label: 'Main flow',
      field: 'mainFlow',
      node: tableOf(
        index('Step'),
        col('Actor action', 'actorAction'),
        col('System response', 'systemResponse'),
      ),
    },
    {
      label: 'Alternative and exception flows',
      field: 'otherFlows',
      node: tableOf(
        id('ID', 'id', 'AF'),
        col('Type (alternative / exception)', 'type'),
        col('At step', 'atStep', integer),
        col('Condition', 'condition'),
        col('What happens', 'whatHappens'),
      ),
    },
  ),
};

export const USER_INTERFACE_LAYOUT: Node = group(
  {
    field: 'elements',
    node: tableOf(col('Screen', 'screen'), col('Element', 'element'), col('Behavior', 'behavior')),
  },
  sub(
    'Design References',
    'designReferences',
    tableOf(col('Reference', 'reference'), col('Link', 'link')),
  ),
);

/** The table of what a module exchanges with the modules and systems around it. */
export const INTERFACES_TABLE: Node = tableOf(
  col('Module / System', 'counterpart'),
  col('Direction (consumes / provides)', 'direction'),
  col('What is exchanged', 'exchanged'),
);
