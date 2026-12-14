import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listArtifacts, parseDesignReadme, renderGallery, resolveEntry } from '../src/artifacts.js';
import { GALLERY_CHOICE, pick } from '../src/commands/artifacts.js';
import type { Prompter } from '../src/prompt.js';

const README = `# Design artifacts

| directory | artifact | version | status |
|---|---|---|---|
| \`pr-edit-links/\` | \`index.html\` | \`v3\` | Approved 2026-12-02 by Luis Soares |
| \`init-paths/\` | https://claude.ai/artifact/abc | — | Draft 2026-12-10 |

## pr-edit-links

> kodi pr edit links the work items an open PR newly references.

## init-paths

"kodi init asks where each kind of artifact is written"
`;

function file(dir: string, rel: string, body = 'x', day?: string): void {
  const p = join(dir, rel);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, body);
  if (day) {
    const t = new Date(`${day}T12:00:00`);
    utimesSync(p, t, t);
  }
}

/** A design folder with a listed page, a listed link, and an unlisted folder. */
function designDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kodi-artifacts-'));
  writeFileSync(join(dir, 'README.md'), README);
  file(dir, 'pr-edit-links/index.html', '<h1>pr</h1>', '2026-12-09');
  file(dir, 'pr-edit-links/assets/a.png', 'png', '2026-12-01');
  file(dir, 'init-paths/canvas/Main.dc.html', '<x-dc></x-dc>', '2026-12-10');
  file(dir, 'zz-notes/notes.md', '# n', '2026-12-03');
  return dir;
}

describe('parseDesignReadme', () => {
  it('reads each row and the story under its heading', () => {
    const { rows, stories } = parseDesignReadme(README);
    expect(rows.get('pr-edit-links')).toEqual({
      artifact: '`index.html`',
      version: 'v3',
      status: 'Approved',
      date: '2026-12-02',
      approver: 'Luis Soares',
    });
    expect(rows.get('init-paths')).toMatchObject({
      status: 'Draft',
      date: '2026-12-10',
      version: undefined,
    });
    expect(stories.get('pr-edit-links')).toBe(
      'kodi pr edit links the work items an open PR newly references.',
    );
    expect(stories.get('init-paths')).toBe('kodi init asks where each kind of artifact is written');
  });
});

describe('resolveEntry', () => {
  it('prefers the file the row names, then index.html, then HTML, then images, then the link', () => {
    expect(resolveEntry(['a.html', 'b.html'], '`b.html`')).toEqual({
      kind: 'html',
      file: 'b.html',
    });
    expect(resolveEntry(['a.html', 'index.html'])).toEqual({ kind: 'html', file: 'index.html' });
    expect(resolveEntry(['shot.png', 'x.md'])).toEqual({ kind: 'image', file: 'shot.png' });
    expect(resolveEntry(['Main.dc.html'], 'https://claude.ai/artifact/abc')).toEqual({
      kind: 'link',
      url: 'https://claude.ai/artifact/abc',
    });
    expect(resolveEntry(['notes.md'])).toEqual({ kind: 'none' });
    expect(
      resolveEntry(['index.html', 'canvas/Main.dc.html', 'canvas/canvas.json'], '`index.html`'),
    ).toEqual({
      kind: 'canvas',
      file: 'canvas/canvas.json',
    });
    expect(resolveEntry(['canvas.json', 'index.html'])).toEqual({
      kind: 'html',
      file: 'index.html',
    });
  });
});

describe('listArtifacts', () => {
  it('lists listed folders newest first, then unlisted ones, with stale and counts', () => {
    const list = listArtifacts(designDir());
    expect(list.map((a) => [a.slug, a.status])).toEqual([
      ['init-paths', 'Draft'],
      ['pr-edit-links', 'Approved'],
      ['zz-notes', 'Unlisted'],
    ]);
    const pr = list[1];
    expect(pr).toMatchObject({ files: 2, staleSince: '2026-12-09', approver: 'Luis Soares' });
    expect(list[0]).toMatchObject({ entry: { kind: 'link' }, staleSince: undefined });
    expect(list[2]).toMatchObject({ date: '2026-12-03', entry: { kind: 'none' } });
  });

  it('is empty for a folder that does not exist', () => {
    expect(listArtifacts(join(tmpdir(), 'kodi-no-such-folder'))).toEqual([]);
  });
});

describe('renderGallery', () => {
  it('draws a card per artifact with its live miniature, escaping the data', () => {
    const dir = designDir();
    file(dir, '<b>x/index.html', 'evil');
    const html = renderGallery(listArtifacts(dir), {
      project: 'kodi',
      designRel: 'docs/artifacts',
      address: '127.0.0.1:1',
    });
    expect(html).toContain('<iframe src="/kodi/artifacts/pr-edit-links/"');
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).toContain('href="https://claude.ai/artifact/abc"');
    expect(html).toContain('No row in docs/artifacts/README.md yet.');
    expect(html).toContain('&lt;b&gt;x/');
    expect(html).not.toContain('<b>x/');
  });

  it('links each card to /<project>/artifacts/<slug>/, and back to every project', () => {
    const html = renderGallery(listArtifacts(designDir()), {
      project: 'my app',
      designRel: 'docs/artifacts',
      address: '127.0.0.1:1',
    });
    // In the same tab, so the browser's Back returns to the gallery; a link opens a new one.
    expect(html).toContain('<a class="card" href="/my%20app/artifacts/pr-edit-links/" data-status');
    expect(html).toContain('href="https://claude.ai/artifact/abc" target="_blank"');
    expect(html).toContain('href="/"');
  });

  it('shows the empty state for no artifacts', () => {
    const html = renderGallery([], {
      project: 'kodi',
      designRel: 'docs/artifacts',
      address: '127.0.0.1:1',
    });
    expect(html).toContain('No artifacts yet');
    expect(html).toContain('/kodi-design &lt;user story&gt;');
  });
});

describe('pick', () => {
  const scripted = (answer: (choices: string[]) => string): Prompter => ({
    select: async (_m, choices) => answer(choices),
    input: async () => '',
    confirm: async () => true,
    close() {},
  });

  it('offers the gallery first, then each artifact', async () => {
    const folder = { dir: designDir(), rel: 'docs/artifacts' };
    const list = listArtifacts(folder.dir);
    let seen: string[] = [];
    const first = await pick(
      scripted((c) => ((seen = c), c[0])),
      folder,
      list,
    );
    expect(seen[0]).toBe(GALLERY_CHOICE);
    expect(seen).toHaveLength(4);
    expect(first).toBe('gallery');
    const one = await pick(
      scripted((c) => c.find((x) => x.startsWith('pr-edit-links'))!),
      folder,
      list,
    );
    expect(one).toMatchObject({ slug: 'pr-edit-links' });
  });
});
