import type { Column, Node } from './layout.js';
import { bullets, mermaid, table } from './markdown.js';
import type { TemplateShape } from './parse.js';

/** An artifact as its type describes it: front matter, one skeleton line and one value per section. */
export interface ArtifactDocument {
  frontMatter: Record<string, unknown>;
  skeleton: Record<string, string>;
  sections: Record<string, unknown>;
}

/**
 * Write the front matter block, fields in the order given. A list is written one
 * item per line, an empty one as `[]`, an unset value as a bare key, and a nested
 * block as one indented line per entry.
 */
export function renderFrontMatter(frontMatter: Record<string, unknown>, order: string[]): string {
  const lines = ['---'];
  for (const key of order) {
    if (!(key in frontMatter) || frontMatter[key] === undefined) continue;
    const value = frontMatter[key];
    if (Array.isArray(value)) {
      if (value.length === 0) lines.push(`${key}: []`);
      else lines.push(`${key}:`, ...value.map((v) => `  - ${scalar(v)}`));
    } else if (value === null) lines.push(`${key}:`);
    else if (typeof value === 'object') {
      const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== null);
      lines.push(`${key}:`, ...entries.map(([k, v]) => `  ${k}: ${scalar(v)}`));
    } else lines.push(`${key}: ${scalar(value)}`);
  }
  lines.push('---');
  return lines.join('\n') + '\n';
}

/** A YAML scalar, quoted only when plain text would read as something else. */
function scalar(value: unknown): string {
  if (typeof value !== 'string') return String(value);
  const plain =
    /^[A-Za-z0-9][^#\n]*$/.test(value) &&
    !/:\s/.test(value) &&
    !/:$/.test(value) &&
    !/\s$/.test(value) &&
    !/^(?:true|false|null|yes|no|~|-?\d+(?:\.\d+)?)$/i.test(value);
  return plain ? value : JSON.stringify(value);
}

/** Write a whole artifact file in the shape its template has. */
export function renderArtifact(
  doc: ArtifactDocument,
  shape: TemplateShape,
  frontMatterOrder: string[],
): string {
  const fields = Object.keys(shape.headings);
  const blocks: string[] = [
    `# ${String(doc.frontMatter.name ?? '')}`,
    '## Skeleton',
    fields
      .map((f, i) => `${i + 1}. **${shape.headings[f]}** — ${doc.skeleton[f] ?? ''}`)
      .join('\n'),
  ];
  fields.forEach((field, i) => {
    blocks.push(`## ${i + 1}. ${shape.headings[field]}`);
    blocks.push(...renderSection(shape.layout[field], doc.sections[field]));
  });
  return renderFrontMatter(doc.frontMatter, frontMatterOrder) + '\n' + blocks.join('\n\n') + '\n';
}

/** The blocks of one section: its content, or the "N/A" bullet with the reason. */
export function renderSection(node: Node, value: unknown): string[] {
  if (isNotApplicable(value)) return [`- N/A: ${value.notApplicable}`];
  return renderNode(node, value);
}

function isNotApplicable(value: unknown): value is { notApplicable: string } {
  return typeof value === 'object' && value !== null && 'notApplicable' in value;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

function renderNode(node: Node, value: unknown): string[] {
  switch (node.kind) {
    case 'table':
      return [renderRows(node.columns, asList(value))];
    case 'numbered': {
      const items = asList(value).map(asText);
      return [
        table(
          node.headers,
          (items.length ? items : ['']).map((item, n) => [String(n + 1), item]),
        ),
      ];
    }
    case 'record': {
      const v = asRecord(value);
      return [
        table(
          node.headers,
          node.rows.map((r) => [r.label, asText(v[r.field])]),
        ),
      ];
    }
    case 'bullets': {
      const items = asList(value).map(asText);
      return [items.length ? bullets(items) : `- ${node.placeholder ?? ''}`];
    }
    case 'fields': {
      const v = asRecord(value);
      const rest = node.rest ? asList(v[node.rest]).map(asText) : [];
      const lines = node.rest ? (rest.length ? rest : ['']) : [];
      return [
        [
          ...lines.map((item) => `- ${item}`),
          ...node.labels.map((l) => `- **${l.label}:** ${asText(v[l.field])}`),
        ].join('\n'),
      ];
    }
    case 'group': {
      const v = asRecord(value);
      return node.parts.flatMap((part) => [
        ...(part.heading ? [`### ${part.heading}`] : []),
        ...(part.label ? [`**${part.label}**`] : []),
        ...renderNode(part.node, part.field ? v[part.field] : v),
      ]);
    }
    case 'blocks': {
      const items = asList(value).map(asRecord);
      return (items.length ? items : [{}]).flatMap((item) => [
        `### ${node.heading.render(item)}`,
        ...renderNode(node.body, item),
      ]);
    }
    case 'rowBlocks': {
      const rows = asList(value).map(asRecord);
      const keyed = rows.length ? rows : [{ [node.key]: node.placeholderKey }];
      return [
        renderRows(node.columns, rows),
        ...keyed.flatMap((row) => [
          `### ${node.heading.render(asText(row[node.key]))}`,
          ...renderNode(node.body, row[node.field]),
        ]),
      ];
    }
    case 'diagrams': {
      const v = asRecord(value);
      return [...asList(v.c4), ...asList(v.other)]
        .map(asRecord)
        .flatMap((d) => [`### ${asText(d.title)}`, mermaid(asText(d.code))]);
    }
  }
}

/** A table of rows; with no row, the one empty row a template shows. */
function renderRows(columns: Column[], rows: unknown[]): string {
  const cells = (row: Record<string, unknown>, n: number) =>
    columns.map((column) => {
      if (column.kind === 'index') return String(n + 1);
      if (column.kind === 'id') {
        return asText(row[column.field]) || (rows.length ? '' : `${column.prefix}-01`);
      }
      return column.codec.render(row[column.field]);
    });
  const lines = rows.length ? rows.map((row, n) => cells(asRecord(row), n)) : [cells({}, 0)];
  return table(
    columns.map((c) => c.header),
    lines,
  );
}
