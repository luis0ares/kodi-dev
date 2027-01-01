import { parse as parseYaml } from 'yaml';
import type { BlockHeading, Column, Layout, Node, Part } from './layout.js';
import { readBlocks, splitFrontMatter, type Block } from './markdown.js';

/** The sections of one template: field -> heading in document order, and each layout. */
export interface TemplateShape {
  headings: Record<string, string>;
  layout: Layout;
}

export interface ParsedArtifact {
  /** The front matter as YAML read it; undefined when the block is missing or broken. */
  frontMatter: unknown;
  title: string;
  skeleton: Record<string, string>;
  sections: Record<string, unknown>;
  /** The numbered `##` headings as the file has them, in order. */
  found: Array<{ number: number; heading: string }>;
  /** The blocks of each section the template knows, by field. */
  blocks: Record<string, Block[]>;
  /** What in the file's structure could not be read as the template lays it out. */
  issues: string[];
}

const NOT_APPLICABLE_RE = /^N\/A\b\s*[:.,;—–-]?\s*(.*)$/i;

/** Read an artifact file into the shape of its type. Never throws on a malformed file. */
export function parseArtifact(text: string, shape: TemplateShape): ParsedArtifact {
  const issues: string[] = [];
  const split = splitFrontMatter(text);
  let frontMatter: unknown;
  if (!split) issues.push('the file does not start with a front matter block');
  else {
    try {
      frontMatter = parseYaml(split.yaml) ?? undefined;
    } catch (e) {
      issues.push(`front matter is not valid YAML: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const all = readBlocks(split ? split.body : text);
  const title = all.find((b) => b.type === 'heading' && b.level === 1);
  const chapters = splitAt(all, (b) => b.type === 'heading' && b.level === 2);

  const fieldOf = new Map(Object.entries(shape.headings).map(([field, h]) => [h, field]));
  const skeleton: Record<string, string> = Object.fromEntries(
    Object.keys(shape.headings).map((field) => [field, '']),
  );
  const sections: Record<string, unknown> = {};
  const blocks: Record<string, Block[]> = {};
  const found: ParsedArtifact['found'] = [];

  for (const chapter of chapters) {
    const heading = chapter.head.type === 'heading' ? chapter.head.text : '';
    if (heading === 'Skeleton') {
      for (const block of chapter.body) {
        if (block.type !== 'ordered') continue;
        for (const item of block.items) {
          const m = /^\*\*(.+?)\*\*\s*—\s*(.*)$/.exec(item);
          const field = m && fieldOf.get(m[1]);
          if (m && field) skeleton[field] = m[2].trim();
        }
      }
      continue;
    }
    const numbered = /^(\d+)\.\s+(.*)$/.exec(heading);
    if (!numbered) {
      issues.push(`unexpected heading "## ${heading}"`);
      continue;
    }
    found.push({ number: Number(numbered[1]), heading: numbered[2] });
    const field = fieldOf.get(numbered[2]);
    if (!field || field in sections) continue;
    blocks[field] = chapter.body;
    sections[field] = parseSection(shape.layout[field], chapter.body, issues, numbered[2]);
  }
  for (const field of Object.keys(shape.headings)) {
    if (!(field in sections)) sections[field] = emptyValue(shape.layout[field]);
  }

  return {
    frontMatter,
    title: title?.type === 'heading' ? title.text : '',
    skeleton,
    sections,
    found,
    blocks,
    issues,
  };
}

/** Cut `blocks` at every block `isHead` accepts; what comes before the first is dropped. */
function splitAt(
  blocks: Block[],
  isHead: (b: Block) => boolean,
): Array<{ head: Block; body: Block[] }> {
  const out: Array<{ head: Block; body: Block[] }> = [];
  for (const block of blocks) {
    if (isHead(block)) out.push({ head: block, body: [] });
    else out[out.length - 1]?.body.push(block);
  }
  return out;
}

/** A section's content, or "N/A" with its reason when the section holds only that. */
function parseSection(node: Node, blocks: Block[], issues: string[], heading: string): unknown {
  if (blocks.length === 1 && blocks[0].type === 'bullets' && blocks[0].items.length === 1) {
    const na = NOT_APPLICABLE_RE.exec(blocks[0].items[0]);
    if (na) return { notApplicable: na[1].trim() };
  }
  return parseNode(node, blocks, (message) => issues.push(`${heading}: ${message}`));
}

type Report = (message: string) => void;

/** What a node reads as when the file has nothing for it. */
export function emptyValue(node: Node): unknown {
  switch (node.kind) {
    case 'table':
    case 'numbered':
    case 'bullets':
    case 'blocks':
    case 'rowBlocks':
      return [];
    case 'record':
      return Object.fromEntries(node.rows.map((r) => [r.field, '']));
    case 'fields':
      return {
        ...(node.rest ? { [node.rest]: [] } : {}),
        ...Object.fromEntries(node.labels.map((l) => [l.field, ''])),
      };
    case 'group':
      return Object.assign(
        {},
        ...node.parts.map((p) =>
          p.field ? { [p.field]: emptyValue(p.node) } : (emptyValue(p.node) as object),
        ),
      );
    case 'diagrams':
      return { c4: [], other: [] };
  }
}

function parseNode(node: Node, blocks: Block[], report: Report): unknown {
  switch (node.kind) {
    case 'table': {
      const t = blocks.find((b) => b.type === 'table');
      return t?.type === 'table' ? parseRows(node.columns, t, report) : [];
    }
    case 'numbered': {
      const t = blocks.find((b) => b.type === 'table');
      if (t?.type !== 'table') return [];
      return t.rows.map((r) => (r[1] ?? '').trim()).filter(Boolean);
    }
    case 'record': {
      const t = blocks.find((b) => b.type === 'table');
      const out = emptyValue(node) as Record<string, string>;
      if (t?.type !== 'table') return out;
      for (const row of node.rows) {
        const line = t.rows.find((r) => r[0] === row.label);
        if (line) out[row.field] = line[1] ?? '';
        else report(`the table has no "${row.label}" row`);
      }
      return out;
    }
    case 'bullets': {
      const b = blocks.find((x) => x.type === 'bullets');
      if (b?.type !== 'bullets') return [];
      const placeholder = node.placeholder?.trim();
      return b.items.filter((item) => item && item !== placeholder);
    }
    case 'fields': {
      const b = blocks.find((x) => x.type === 'bullets');
      const out = emptyValue(node) as Record<string, unknown>;
      if (b?.type !== 'bullets') return out;
      const rest: string[] = [];
      for (const item of b.items) {
        const m = /^\*\*(.+?):\*\*\s*(.*)$/.exec(item);
        const label = m && node.labels.find((l) => l.label === m[1]);
        if (m && label) out[label.field] = m[2].trim();
        else if (item) rest.push(item);
      }
      if (node.rest) out[node.rest] = rest;
      return out;
    }
    case 'group':
      return parseGroup(node.parts, blocks, report);
    case 'blocks':
      return parseBlocks(node.heading, node.body, blocks, report);
    case 'rowBlocks': {
      const t = blocks.find((b) => b.type === 'table');
      const rows = (t?.type === 'table' ? parseRows(node.columns, t, report) : []) as Array<
        Record<string, unknown>
      >;
      for (const row of rows) row[node.field] = [];
      for (const block of splitAt(blocks, isHeading(3))) {
        const text = block.head.type === 'heading' ? block.head.text : '';
        const key = node.heading.parse(text);
        const content = parseNode(node.body, block.body, report);
        const row = rows.find((r) => key !== undefined && r[node.key] === key);
        if (row) row[node.field] = content;
        else if (!isEmpty(content)) report(`"### ${text}" matches no row of the table`);
      }
      return rows;
    }
    case 'diagrams': {
      const out: { c4: unknown[]; other: unknown[] } = { c4: [], other: [] };
      let title = '';
      for (const block of blocks) {
        if (block.type === 'heading') title = block.text;
        if (block.type !== 'code' || block.lang !== 'mermaid') continue;
        const kind = block.code.trim().split(/\s+/)[0] ?? '';
        (node.c4.includes(kind) ? out.c4 : out.other).push({ title, kind, code: block.code });
      }
      return out;
    }
  }
}

const isHeading = (level: number) => (b: Block) => b.type === 'heading' && b.level === level;

/** True when `block` opens `part`: its `###` heading or its bold label. */
function opens(part: Part, block: Block): boolean {
  if (part.heading) return block.type === 'heading' && block.text === part.heading;
  if (part.label) return block.type === 'text' && block.text === `**${part.label}**`;
  return false;
}

/** How many leading blocks of `blocks` a part without a heading takes. */
function taken(node: Node, blocks: Block[]): number {
  const wanted =
    node.kind === 'table' || node.kind === 'record' || node.kind === 'numbered'
      ? 'table'
      : node.kind === 'bullets' || node.kind === 'fields'
        ? 'bullets'
        : undefined;
  if (!wanted) return blocks.length;
  const at = blocks.findIndex((b) => b.type === wanted);
  return at === -1 ? 0 : at + 1;
}

function parseGroup(parts: Part[], blocks: Block[], report: Report): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const put = (part: Part, value: unknown) => {
    if (part.field) out[part.field] = value;
    else Object.assign(out, value);
  };
  let at = 0;
  parts.forEach((part, n) => {
    const later = parts.slice(n + 1).filter((p) => p.heading || p.label);
    const nextMarker = (from: number) => {
      const i = blocks.findIndex((b, k) => k >= from && later.some((p) => opens(p, b)));
      return i === -1 ? blocks.length : i;
    };
    if (part.heading || part.label) {
      const start = blocks.findIndex((b, k) => k >= at && opens(part, b));
      if (start === -1) {
        report(`missing "${part.heading ? `### ${part.heading}` : `**${part.label}**`}"`);
        put(part, emptyValue(part.node));
        return;
      }
      const end = nextMarker(start + 1);
      put(part, parseNode(part.node, blocks.slice(start + 1, end), report));
      at = end;
      return;
    }
    const window = blocks.slice(at, nextMarker(at));
    put(part, parseNode(part.node, window, report));
    at += taken(part.node, window);
  });
  return out;
}

function parseBlocks(
  heading: BlockHeading,
  body: Node,
  blocks: Block[],
  report: Report,
): Array<Record<string, unknown>> {
  const items: Array<Record<string, unknown>> = [];
  for (const block of splitAt(blocks, isHeading(3))) {
    const text = block.head.type === 'heading' ? block.head.text : '';
    const named = heading.parse(text);
    if (!named) report(`"### ${text}" is not a heading this section expects`);
    const content = parseNode(body, block.body, report) as Record<string, unknown>;
    const item = { ...(named ?? {}), ...content };
    const { [heading.idField ?? '']: _id, ...rest } = item;
    if (!isEmpty(rest)) items.push(item);
  }
  return items;
}

function parseRows(
  template: Column[],
  table: Extract<Block, { type: 'table' }>,
  report: Report,
): Array<Record<string, unknown>> {
  const older = template.filter(
    (c) => !(c.kind === 'value' && c.added) || table.header.includes(c.header),
  );
  // A table is an older one only when nothing but the later columns is missing.
  const columns = older.length === table.header.length ? older : template;
  if (table.header.length !== columns.length) {
    report(
      `the table has ${table.header.length} columns (${table.header.join(' | ')}); ` +
        `expected ${columns.map((c) => c.header).join(' | ')}`,
    );
  }
  const rows: Array<Record<string, unknown>> = [];
  for (const cells of table.rows) {
    const row: Record<string, unknown> = {};
    let filled = false;
    columns.forEach((column, i) => {
      const cell = (cells[i] ?? '').trim();
      if (column.kind === 'index') return;
      if (column.kind === 'id') {
        row[column.field] = cell;
        return;
      }
      if (cell) filled = true;
      const value = column.codec.parse(cell);
      if (value !== undefined) row[column.field] = value;
    });
    if (filled) rows.push(row);
  }
  return rows;
}

/** True when a parsed value holds no content at all. */
export function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return true;
  if (Array.isArray(value)) return value.every(isEmpty);
  if (typeof value === 'object') return Object.values(value).every(isEmpty);
  return false;
}
