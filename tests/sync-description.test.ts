import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const repo = resolve(__dirname, '..');
const script = join(repo, 'scripts', 'sync-description.mjs');

describe('sync-description', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kodi-description-'));
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: 'x', description: 'old', version: '1.0.0' }),
    );
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  function sync(readme: string) {
    writeFileSync(join(dir, 'README.md'), readme);
    const r = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf-8' });
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'));
    return { status: r.status, stderr: r.stderr, pkg };
  }

  it('writes the first paragraph as plain text and keeps the other fields', () => {
    const { status, pkg } = sync(
      '# x\n\n**x** helps [Claude Code](https://example.com)\nrun `x`.\n\n## More\n\nRest.\n',
    );
    expect(status).toBe(0);
    expect(pkg).toEqual({ name: 'x', description: 'x helps Claude Code run x.', version: '1.0.0' });
  });

  it.each([
    ['no title', 'Just text.\n\nMore.\n'],
    ['a heading instead of a paragraph', '# x\n\n## More\n\nRest.\n'],
    ['a paragraph that is too long', `# x\n\n${'a'.repeat(256)}\n`],
  ])('fails on %s and leaves package.json alone', (_name, readme) => {
    const { status, stderr, pkg } = sync(readme);
    expect(status).toBe(1);
    expect(stderr).toContain('ERROR');
    expect(pkg.description).toBe('old');
  });

  it("accepts this package's own README", () => {
    expect(sync(readFileSync(join(repo, 'README.md'), 'utf-8')).status).toBe(0);
  });
});
