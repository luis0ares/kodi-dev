/**
 * The small slice of Markdown an artifact is written in: a YAML front matter block,
 * headings, tables, bullet and numbered lists, fenced code and plain lines. Reading
 * turns a file into blocks; the writers here turn values back into the same text.
 */
export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'table'; header: string[]; rows: string[][] }
  | { type: 'bullets'; items: string[] }
  | { type: 'ordered'; items: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'text'; text: string };

const FRONT_MATTER_RE = /^---\n([\s\S]*?)\n---\n?/;
const FENCE_RE = /^```(.*)$/;

/** Split a file into its front matter YAML and the body after it. */
export function splitFrontMatter(text: string): { yaml: string; body: string } | undefined {
  const m = FRONT_MATTER_RE.exec(text.replace(/\r\n/g, '\n'));
  if (!m) return undefined;
  return { yaml: m[1], body: text.replace(/\r\n/g, '\n').slice(m[0].length) };
}

/** The cells of one table line, without the outer pipes. */
function tableCells(line: string): string[] {
  const inner = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return inner.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

function isTableSeparator(line: string): boolean {
  return /^\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line.trim());
}

/** Read a Markdown body as a flat list of blocks, in order. */
export function readBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const fence = FENCE_RE.exec(line);
    if (fence) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) code.push(lines[i++]);
      i++;
      out.push({ type: 'code', lang: fence[1].trim(), code: code.join('\n') });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      out.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() });
      i++;
      continue;
    }
    if (line.trim().startsWith('|')) {
      const table: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) table.push(lines[i++]);
      const rows = table.filter((l) => !isTableSeparator(l)).map(tableCells);
      out.push({ type: 'table', header: rows[0] ?? [], rows: rows.slice(1) });
      continue;
    }
    const listKind = listItem(line)?.kind;
    if (listKind) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const item = listItem(lines[i]);
        if (item?.kind === listKind) items.push(item.text);
        else if (/^\s+\S/.test(lines[i]) && items.length)
          items[items.length - 1] = `${items[items.length - 1]} ${lines[i].trim()}`.trim();
        else break;
        i++;
      }
      out.push({ type: listKind, items });
      continue;
    }
    const text: string[] = [];
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) text.push(lines[i++]);
    out.push({ type: 'text', text: text.join('\n').trim() });
  }
  return out;
}

function listItem(line: string): { kind: 'bullets' | 'ordered'; text: string } | undefined {
  const bullet = /^-(?:\s+(.*))?$/.exec(line);
  if (bullet) return { kind: 'bullets', text: (bullet[1] ?? '').trim() };
  const ordered = /^\d+\.(?:\s+(.*))?$/.exec(line);
  if (ordered) return { kind: 'ordered', text: (ordered[1] ?? '').trim() };
  return undefined;
}

function startsBlock(line: string): boolean {
  return (
    FENCE_RE.test(line) ||
    /^#{1,6}\s/.test(line) ||
    line.trim().startsWith('|') ||
    listItem(line) !== undefined
  );
}

/**
 * Remove every HTML comment outside a code fence, then close the gaps they leave:
 * blocks end up one blank line apart, as the renderer writes them.
 */
export function stripComments(markdown: string): string {
  const kept: string[] = [];
  let inFence = false;
  let outside: string[] = [];
  const flush = () => {
    if (outside.length) kept.push(outside.join('\n').replace(/<!--[\s\S]*?-->/g, ''));
    outside = [];
  };
  for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
    if (FENCE_RE.test(line)) {
      if (!inFence) flush();
      inFence = !inFence;
      kept.push(line);
    } else if (inFence) kept.push(line);
    else outside.push(line);
  }
  flush();
  const lines = kept.join('\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    const blank = !line.trim();
    if (blank && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(blank ? '' : line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n') + '\n';
}

/** True when `text` holds an HTML comment outside a code fence. */
export function hasComment(markdown: string): boolean {
  let inFence = false;
  const outside: string[] = [];
  for (const line of markdown.split('\n')) {
    if (FENCE_RE.test(line)) inFence = !inFence;
    else if (!inFence) outside.push(line);
  }
  return /<!--/.test(outside.join('\n'));
}

function cell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

export function tableRow(cells: string[]): string {
  return `| ${cells.map(cell).join(' | ')} |`;
}

/** A whole table: header, separator and one line per row. */
export function table(header: string[], rows: string[][]): string {
  return [tableRow(header), `|${header.map(() => '---').join('|')}|`, ...rows.map(tableRow)].join(
    '\n',
  );
}

export function bullets(items: string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

export function mermaid(code: string): string {
  return '```mermaid\n' + code + '\n```';
}
