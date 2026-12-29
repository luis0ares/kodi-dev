/**
 * Minimal Markdown → HTML converter. Azure DevOps stores rich-text fields
 * (System.Description) as HTML — raw Markdown renders as literal characters. This
 * covers the ticket body shape (headings, lists, checkboxes, tables, bold, code,
 * paragraphs) and passes HTML comments through untouched so the canonical
 * `<!-- kodi:ticket … -->` marker survives the round-trip.
 */

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inline(s: string): string {
  return escapeHtml(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}

export function mdToHtml(md: string): string {
  const out: string[] = [];
  let list: 'ul' | null = null;
  let table = false;
  const closeTable = () => {
    if (table) {
      out.push('</table>');
      table = false;
    }
  };
  const closeList = () => {
    if (list) {
      out.push('</ul>');
      list = null;
    }
  };

  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();

    // Pass HTML comments (the kodi marker) through verbatim.
    if (/^<!--/.test(line.trim())) {
      closeList();
      out.push(line);
      continue;
    }
    if (line.trim() === '') {
      closeList();
      closeTable();
      continue;
    }
    if (line.trim().startsWith('|')) {
      closeList();
      const cells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split(/(?<!\\)\|/)
        .map((c) => c.trim().replace(/\\\|/g, '|'));
      // The separator row under a table header carries no content.
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      if (!table) {
        out.push('<table>');
        table = true;
        out.push(`<tr>${cells.map((c) => `<th>${inline(c)}</th>`).join('')}</tr>`);
      } else out.push(`<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`);
      continue;
    }
    closeTable();
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }
    const item = /^[-*]\s+(.*)$/.exec(line);
    if (item) {
      if (!list) {
        out.push('<ul>');
        list = 'ul';
      }
      // Azure DevOps renders the description as HTML and does NOT turn a markdown
      // task-list marker ("[ ]" / "[x]") into a checkbox — it shows the literal
      // brackets. Emit a real HTML checkbox input instead so the box is checkable.
      const task = /^\[([ xX])\]\s+(.*)$/.exec(item[1]);
      if (task) {
        const checked = task[1].toLowerCase() === 'x' ? ' checked' : '';
        out.push(`<li><input type="checkbox"${checked} /> ${inline(task[2])}</li>`);
      } else {
        out.push(`<li>${inline(item[1])}</li>`);
      }
      continue;
    }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  closeTable();
  return out.join('\n');
}
