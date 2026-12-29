/**
 * Line-level access to the numbered `##` sections of an artifact file, for the few
 * places that read or rewrite one piece of a file and must leave the rest as it is.
 */

/** The lines of `text` with, for each, whether it sits inside a code fence. */
function fenced(text: string): Array<{ line: string; code: boolean }> {
  let inFence = false;
  return text.split('\n').map((line) => {
    const fence = /^```/.test(line);
    const code = inFence || fence;
    if (fence) inFence = !inFence;
    return { line, code };
  });
}

/** The line span of the body of `## N. <heading>`: after the heading, up to the next `##`. */
export function sectionSpan(
  text: string,
  heading: string,
): { start: number; end: number } | undefined {
  const lines = fenced(text);
  const isHead = (i: number) => !lines[i].code && /^## /.test(lines[i].line);
  const at = lines.findIndex(
    (l, i) => isHead(i) && l.line.replace(/^## (?:\d+\.\s+)?/, '').trim() === heading,
  );
  if (at === -1) return undefined;
  let end = at + 1;
  while (end < lines.length && !isHead(end)) end++;
  return { start: at + 1, end };
}

/** The body of a section as written, without the blank lines around it. */
export function sectionText(text: string, heading: string): string | undefined {
  const span = sectionSpan(text, heading);
  if (!span) return undefined;
  return text.split('\n').slice(span.start, span.end).join('\n').trim();
}

/**
 * Put `table` in place of the first table of a section. A section with no table has
 * its whole body replaced. Every line outside the section stays as it is.
 */
export function replaceSectionTable(text: string, heading: string, table: string): string {
  const span = sectionSpan(text, heading);
  if (!span) return text;
  const lines = text.split('\n');
  const marks = fenced(text);
  const isRow = (i: number) => !marks[i].code && lines[i].trim().startsWith('|');
  let first = span.start;
  while (first < span.end && !isRow(first)) first++;
  if (first === span.end) {
    const tail = lines.slice(span.end);
    return [...lines.slice(0, span.start), '', table, ...(tail.length ? ['', ...tail] : [''])].join(
      '\n',
    );
  }
  let last = first;
  while (last < span.end && isRow(last)) last++;
  return [...lines.slice(0, first), table, ...lines.slice(last)].join('\n');
}

/** The `###` blocks of a section body: each heading with the lines under it. */
export function subBlocks(body: string): Array<{ heading: string; text: string }> {
  const out: Array<{ heading: string; lines: string[] }> = [];
  for (const { line, code } of fenced(body)) {
    const m = !code && /^### (.*)$/.exec(line);
    if (m) out.push({ heading: m[1].trim(), lines: [] });
    else out[out.length - 1]?.lines.push(line);
  }
  return out.map((b) => ({ heading: b.heading, text: b.lines.join('\n').trim() }));
}
