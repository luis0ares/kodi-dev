#!/usr/bin/env node
// Sets the package.json description to the README's first paragraph, as plain text.
// Works on the current directory. Fails, changing nothing, when that paragraph is
// missing or too long for a one-line summary.

import { readFileSync, writeFileSync } from 'node:fs';

const MAX_LENGTH = 255;

function fail(msg) {
  console.error(`[sync-description] ERROR: ${msg}`);
  process.exit(1);
}

/** The paragraph right under the README's title, without its Markdown marks. */
function readmeSummary(readme) {
  const blocks = readme
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n/);
  if (!/^# /.test(blocks[0])) fail('README.md must start with a "# " title.');
  const paragraph = blocks[1]?.trim() ?? '';
  if (!paragraph || /^(#|[-*+] |\d+\. |```|---|\||<|!\[|\[!)/.test(paragraph)) {
    fail('README.md needs a plain paragraph right under its title.');
  }
  return paragraph
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const description = readmeSummary(readFileSync('README.md', 'utf-8'));
if (description.length > MAX_LENGTH) {
  fail(`the README's first paragraph has ${description.length} characters, over ${MAX_LENGTH}.`);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf-8'));
pkg.description = description;
writeFileSync('package.json', `${JSON.stringify(pkg, null, 2)}\n`, 'utf-8');
console.log(`[sync-description] ${description}`);
