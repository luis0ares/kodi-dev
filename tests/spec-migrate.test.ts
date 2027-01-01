import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadIndex } from '../src/spec/artifacts.js';
import { writeFileAtomic } from '../src/spec/files.js';
import { lintArtifact } from '../src/spec/lint.js';
import { migrateDocuments, renderDocumentMigration } from '../src/spec/migrate.js';
import { supersede } from '../src/spec/lifecycle.js';
import { specProject } from './helpers/spec-project.js';

let p: ReturnType<typeof specProject>;
let prd: string;
beforeEach(() => {
  p = specProject();
  prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [p.approvedHld()] });
  p.approve(prd);
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

const migrate = () => migrateDocuments(p.root);
const path = (id: string) => relative(p.dir, p.get(id).path);
const stored = (id: string) => p.get(id).stored;
/** The text below the front matter. */
const body = (text: string) => text.slice(text.indexOf('\n---', 3) + 4);
const texts = (root = p.root) =>
  new Map(loadIndex(root).all.map((a) => [a.path, readFileSync(a.path, 'utf-8')]));
/** Rewrite a document as a kodi that knew only `deprecated` and `superseded_by` left it. */
const age = (id: string) =>
  p.write(
    id,
    p
      .read(id)
      .replace('status: superseded', 'status: deprecated')
      .replace(/^supersedes:\n(?: {2}- .*\n)+/m, ''),
  );

describe('migrating the documents of a project', () => {
  it('makes a replaced document superseded and completes the other side, chains included', () => {
    const second = p.replace(prd);
    const third = p.replace(second);
    const now = [prd, second, third].map((id) => p.read(id));
    [prd, second, third].forEach(age);
    const report = migrate();
    expect(report).toEqual({
      changed: [
        { path: path(prd), what: `deprecated -> superseded (superseded_by ${second})` },
        {
          path: path(second),
          what: `deprecated -> superseded (superseded_by ${third}); supersedes ${prd}`,
        },
        { path: path(third), what: `supersedes ${second}` },
      ],
      skipped: [],
      withoutReason: [],
      failed: false,
    });
    expect([prd, second, third].map((id) => p.read(id))).toEqual(now);
  });

  it('writes replacements first, and a second run changes nothing', () => {
    const second = p.replace(prd);
    const third = p.replace(second);
    [prd, second, third].forEach(age);
    const written: string[] = [];
    const write = (file: string, content: string) => {
      written.push(relative(p.dir, file));
      writeFileAtomic(file, content);
    };
    migrateDocuments(p.root, { write });
    expect(written).toEqual([third, second, prd].map(path));
    const after = texts();
    const again = migrateDocuments(p.root, { write });
    expect(written).toHaveLength(3);
    expect(texts()).toEqual(after);
    expect(renderDocumentMigration(again)).toBe('Documents: nothing to migrate.\n');
  });

  it('completes a replacement still waiting, and one that lists only some', () => {
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    const next = p.sibling(prd, 'One for both');
    supersede(p.index(), p.get(other), p.get(next));
    supersede(p.index(), p.get(prd), p.get(next));
    p.write(next, p.read(next).replace(`  - ${prd}\n  - ${other}\n`, `  - ${other}\n`));
    expect(migrate().changed).toEqual([{ path: path(next), what: `supersedes ${prd}` }]);
    expect(stored(next)).toMatchObject({ status: 'draft', supersedes: [prd, other] });
    expect(stored(prd).status).toBe('approved');
  });

  it('keeps the text below the front matter byte for byte', () => {
    const next = p.replace(prd);
    age(prd);
    const text = (p.read(prd) + '\ntrailing  \n\n\n').replace(/\n/g, '\r\n') + 'a lone\nline';
    p.write(prd, text);
    expect(migrate().failed).toBe(false);
    expect(stored(prd)).toMatchObject({ status: 'superseded', superseded_by: next });
    expect(p.read(prd)).toBe(text.replace('status: deprecated', 'status: superseded'));
  });

  it('leaves a deprecated document with no replacement, and reports it until it has a reason', () => {
    p.write(prd, p.read(prd).replace('status: approved', 'status: deprecated'));
    const before = p.read(prd);
    const report = migrate();
    expect(p.read(prd)).toBe(before);
    expect(renderDocumentMigration(report)).toBe(
      'Deprecated with no replacement and no reason. Tell the session why each one stopped being true:\n' +
        `  ${prd}  ${path(prd)}: kodi spec deprecate ${prd} --reason "<why>", after the approval question\n`,
    );
    p.deprecate(prd, 'Dropped');
    expect(migrate().withoutReason).toEqual([]);
  });

  it('skips and names what it cannot read, and migrates the rest', () => {
    const hld = p.get(prd).frontMatter.derived_from as string[];
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: hld });
    p.approve(adr);
    const by = p.replace(adr);
    [adr, by].forEach(age);
    const good = p.read(prd);
    const cases: Array<[string, string]> = [
      ['# No front matter\n', 'it does not start with a front matter block'],
      [good.replace('name: Opt-in', 'name: "Opt-in'), 'front matter is not valid YAML'],
      [good.replace('artifact: prd', 'artifact: adr'), 'artifact "adr" is not prd'],
      [good.replace('type: general', 'type: poem'), 'type "poem" is unknown'],
      [good.replace('status: approved', 'status: done'), 'status "done" is unknown'],
      [
        good.replace('name: Opt-in\n', 'name: Opt-in\nowner: me\n'),
        'front matter fields are not the ones kodi writes, in their order',
      ],
      ...(
        [
          [prd, 'superseded_by names itself'],
          ['PRD-0099', 'superseded_by PRD-0099 does not exist'],
          [adr, `superseded_by ${adr} is of another kind`],
          ['soon', 'superseded_by "soon" is not an ID'],
        ] as const
      ).map(([id, why]): [string, string] => [
        good.replace('superseded_by:', `superseded_by: ${id}`),
        why,
      ]),
    ];
    for (const [text, why] of cases) {
      p.write(prd, text);
      expect(migrate().skipped, why).toEqual([{ path: path(prd), why }]);
      expect(p.read(prd)).toBe(text);
    }
    expect(stored(adr).status).toBe('superseded');
    expect(stored(by).supersedes).toEqual([adr]);
  });

  it('skips a loop of replacements, and what a skipped document replaces', () => {
    const second = p.replace(prd);
    const third = p.replace(second);
    [prd, second, third].forEach(age);
    const was = p.read(third);
    p.write(third, was.replace('superseded_by:', `superseded_by: ${second}`));
    expect(migrate().skipped.map((s) => s.why)).toEqual([
      `superseded_by ${second} was skipped`,
      `superseded_by ${third} leads back to it`,
      `superseded_by ${second} leads back to it`,
    ]);
    p.write(third, was.replace('status: approved', 'status: done'));
    expect(migrate()).toMatchObject({
      changed: [],
      skipped: [
        { why: `superseded_by ${second} was skipped` },
        { why: `superseded_by ${third} was skipped` },
        { why: 'status "done" is unknown' },
      ],
    });
  });

  it('skips two files of one ID, and a file the system does not let it read', () => {
    const twin = join(dirname(p.get(prd).path), 'prd-0001-twin.md');
    writeFileSync(twin, p.read(prd));
    expect(migrate().skipped.map((s) => s.why)).toEqual([
      `another file is ${prd} too`,
      `another file is ${prd} too`,
    ]);
    rmSync(twin);
    mkdirSync(join(dirname(twin), 'prd-0002-folder.md'));
    const [skipped] = migrate().skipped;
    expect(skipped.path).toMatch(/prd-0002-folder\.md$/);
    expect(skipped.why).toMatch(/^could not be read \(/);
  });

  it('goes on after a write that fails, says so, and completes on the next run', () => {
    const next = p.replace(prd);
    [prd, next].forEach(age);
    const report = migrateDocuments(p.root, {
      write: (file, content) => {
        if (file === p.get(next).path) throw new Error('disk full');
        writeFileAtomic(file, content);
      },
    });
    expect(report.failed).toBe(true);
    expect(renderDocumentMigration(report)).toBe(
      'Documents migrated (front matter only; review them with git diff):\n' +
        `  ${path(prd)}: deprecated -> superseded (superseded_by ${next})\n\n` +
        'Documents skipped, not changed:\n' +
        `  ${path(next)}: could not be written (disk full); run kodi upgrade again\n`,
    );
    expect(migrate()).toMatchObject({ failed: false, changed: [{ path: path(next) }] });
    expect(migrate().changed).toEqual([]);
  });

  it('has nothing to do in a project with no documents', () => {
    expect(migrateDocuments(join(p.dir, 'nowhere'))).toMatchObject({ changed: [], failed: false });
  });
});

describe('migrating the documents of this repository, in a copy', () => {
  let copy: string;
  beforeEach(() => {
    copy = mkdtempSync(join(tmpdir(), 'kodi-migrate-'));
    mkdirSync(join(copy, '.claude'));
    writeFileSync(join(copy, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
    const docs = fileURLToPath(new URL('../docs/hld/', import.meta.url));
    cpSync(docs, join(copy, 'docs', 'hld'), { recursive: true });
  });
  afterEach(() => rmSync(copy, { recursive: true, force: true }));

  it('reads them all, changes only statuses and links, once, and leaves them clean', () => {
    const root = join(copy, 'docs', 'hld');
    const before = texts(root);
    const report = migrateDocuments(root);
    expect(report).toMatchObject({ skipped: [], failed: false });
    const after = texts(root);
    const changed: string[] = [];
    for (const [file, text] of before) {
      const now = after.get(file)!;
      expect(body(now), file).toBe(body(text));
      if (now === text) continue;
      changed.push(relative(copy, file));
      const rest = (t: string) =>
        t.replace(/^status: .*\n/m, '').replace(/^supersedes:\n(?: {2}- .*\n)+/m, '');
      expect(rest(now), file).toBe(rest(text));
    }
    expect(report.changed.map((c) => c.path).sort()).toEqual(changed.sort());
    expect(migrateDocuments(root).changed).toEqual([]);
    expect(texts(root)).toEqual(after);
    const index = loadIndex(root);
    const findings = index.all.flatMap((a) => lintArtifact(index, a));
    expect(findings.filter((f) => f.message.startsWith('not migrated'))).toEqual([]);
    expect(findings.filter((f) => f.rule.startsWith('LNK') && f.severity === 'error')).toEqual([]);
  });
});
