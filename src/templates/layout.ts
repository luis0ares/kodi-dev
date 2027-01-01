/**
 * How one section of a template is laid out in Markdown. A layout names the shape
 * (a table, a bullet list, labelled bullets, sub-sections, repeating blocks) and
 * the field each piece fills, so one parser and one renderer serve every template.
 */

/** How a table cell is read into a value and written back. */
export interface Codec {
  parse(cell: string): unknown;
  render(value: unknown): string;
}

export const text: Codec = {
  parse: (cell) => cell,
  render: (value) => (typeof value === 'string' ? value : ''),
};

/** A cell that may stay empty; an empty one is left out of the row. */
export const optionalText: Codec = {
  parse: (cell) => cell || undefined,
  render: (value) => (typeof value === 'string' ? value : ''),
};

/** A yes / no cell. Anything else is kept as written, for validation to refuse. */
export const flag: Codec = {
  parse: (cell) => {
    if (!cell) return undefined;
    if (/^yes$/i.test(cell)) return true;
    if (/^no$/i.test(cell)) return false;
    return cell;
  },
  render: (value) => (value === true ? 'yes' : value === false ? 'no' : String(value ?? '')),
};

/** A whole-number cell. Anything else is kept as written, for validation to refuse. */
export const integer: Codec = {
  parse: (cell) => (cell ? (/^\d+$/.test(cell) ? Number(cell) : cell) : undefined),
  render: (value) => String(value ?? ''),
};

/** A sub task's status: a plain word, or `promoted to TASK-NNNN`. */
export const subTaskStatus: Codec = {
  parse: (cell) => {
    const promoted = /^promoted to (\S+)$/i.exec(cell);
    return promoted ? { promotedTo: promoted[1].toUpperCase() } : cell;
  },
  render: (value) =>
    typeof value === 'object' && value !== null && 'promotedTo' in value
      ? `promoted to ${String(value.promotedTo)}`
      : String(value ?? ''),
};

/** A list of IDs separated by commas, or `none`. An empty cell is kept, for validation to refuse. */
export const idList: Codec = {
  parse: (cell) => (/^none$/i.test(cell) ? [] : cell.split(',').map((id) => id.trim())),
  render: (value) => (Array.isArray(value) ? value.join(', ') || (value.length ? '' : 'none') : ''),
};

/** The child work item of a sub task: its number, or `promoted to TASK-NNNN`. */
export const workItemCell: Codec = {
  parse: (cell) => {
    const promoted = /^promoted to (\S+)$/i.exec(cell);
    if (promoted) return { promotedTo: promoted[1].toUpperCase() };
    return cell ? (/^\d+$/.test(cell) ? Number(cell) : cell) : undefined;
  },
  render: (value) => subTaskStatus.render(value),
};

export type Column =
  /** A position column (`#`, `Step`): written as 1, 2, 3 and never stored. */
  | { kind: 'index'; header: string }
  /** A local ID column (`FR-01`): stored, and prefilled on an empty row. */
  | { kind: 'id'; header: string; field: string; prefix: string }
  | {
      kind: 'value';
      header: string;
      field: string;
      codec: Codec;
      /** The column came later: a table written before it is read without it. */
      added?: boolean;
    };

export const index = (header: string): Column => ({ kind: 'index', header });
export const id = (header: string, field: string, prefix: string): Column => ({
  kind: 'id',
  header,
  field,
  prefix,
});
export const col = (header: string, field: string, codec: Codec = text): Column => ({
  kind: 'value',
  header,
  field,
  codec,
});

/** A column a table written before it may lack. */
export const addedCol = (header: string, field: string, codec: Codec): Column => ({
  kind: 'value',
  header,
  field,
  codec,
  added: true,
});

/** One piece of a group: an optional `###` heading or bold label, then its content. */
export interface Part {
  /** The field the content fills; without one, the content's fields join the group's. */
  field?: string;
  heading?: string;
  label?: string;
  node: Node;
}

/** The `###` heading of a repeating block, and the fields it carries. */
export interface BlockHeading {
  parse(text: string): Record<string, string> | undefined;
  render(item: Record<string, unknown>): string;
  /** A heading field that is prefilled, so it does not make a block count as filled. */
  idField?: string;
}

export type Node =
  /** A table whose rows are a list. */
  | { kind: 'table'; columns: Column[] }
  /** A numbered table with one text column, read as a list of strings. */
  | { kind: 'numbered'; headers: [string, string] }
  /** A two-column table with fixed rows: one field per row label. */
  | { kind: 'record'; headers: [string, string]; rows: Array<{ label: string; field: string }> }
  /** A bullet list of strings. An empty list is written as one bullet holding `placeholder`. */
  | { kind: 'bullets'; placeholder?: string }
  /** `- **Label:** value` bullets; plain bullets before them fill the list named `rest`. */
  | { kind: 'fields'; labels: Array<{ label: string; field: string }>; rest?: string }
  /** Several pieces in a fixed order, making one object. */
  | { kind: 'group'; parts: Part[] }
  /** One `###` block per item of a list. */
  | { kind: 'blocks'; heading: BlockHeading; body: Node }
  /** A table, then one `###` block per row holding that row's nested list. */
  | {
      kind: 'rowBlocks';
      columns: Column[];
      /** The row field a block's heading names. */
      key: string;
      /** The row field the block's content fills. */
      field: string;
      heading: { parse(text: string): string | undefined; render(key: string): string };
      /** The key written on the block of an empty section. */
      placeholderKey: string;
      body: Node;
    }
  /** Mermaid blocks, each under its own heading, split into C4 and other diagrams. */
  | { kind: 'diagrams'; c4: readonly string[] };

export const tableOf = (...columns: Column[]): Node => ({ kind: 'table', columns });
export const numbered = (indexHeader: string, header: string): Node => ({
  kind: 'numbered',
  headers: [indexHeader, header],
});
export const record = (
  headers: [string, string],
  ...rows: Array<[label: string, field: string]>
): Node => ({
  kind: 'record',
  headers,
  rows: rows.map(([label, field]) => ({ label, field })),
});
export const bulletList = (placeholder?: string): Node => ({ kind: 'bullets', placeholder });
export const fields = (labels: Array<[label: string, field: string]>, rest?: string): Node => ({
  kind: 'fields',
  labels: labels.map(([label, field]) => ({ label, field })),
  rest,
});
export const group = (...parts: Part[]): Node => ({ kind: 'group', parts });
export const diagrams = (c4: readonly string[]): Node => ({ kind: 'diagrams', c4 });

/** A heading written as a `{placeholder}` stands for an empty value. */
export function unlessPlaceholder(value: string): string {
  return /^\{[^}]*\}$/.test(value.trim()) ? '' : value.trim();
}

/** A block headed by one name, e.g. `### {process name}`. */
export const namedHeading = (field: string, placeholder: string): BlockHeading => ({
  parse: (t) => ({ [field]: unlessPlaceholder(t) }),
  render: (item) => (typeof item[field] === 'string' && item[field] ? item[field] : placeholder),
});

/** The Open Questions table every template ends with. */
export const OPEN_QUESTIONS: Node = tableOf(
  index('#'),
  col('Question', 'question'),
  col('Owner', 'owner'),
  col('Due', 'due'),
);

/** Section field -> its layout. */
export type Layout = Record<string, Node>;

/** A piece of a group under its own `###` heading. */
export const sub = (heading: string, field: string, node: Node): Part => ({ heading, field, node });

/** Tables several templates share. */
export const GOALS_AND_NON_GOALS: Node = group(
  sub('Goals', 'goals', tableOf(id('ID', 'id', 'G'), col('Goal', 'goal'))),
  sub('Non-Goals', 'nonGoals', bulletList()),
);
export const ASSUMPTIONS_AND_CONSTRAINTS: Node = group(
  sub('Assumptions', 'assumptions', bulletList()),
  sub('Constraints', 'constraints', tableOf(col('Constraint', 'constraint'), col('Type', 'type'))),
);
export const RISKS: Node = tableOf(
  col('Risk', 'risk'),
  col('Likelihood', 'likelihood'),
  col('Impact', 'impact'),
  col('Mitigation', 'mitigation'),
);
