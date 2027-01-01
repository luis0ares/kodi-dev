import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadIndex, mustGet, writeFrontMatter } from '../src/spec/artifacts.js';
import { GroupWriteError, writeFilesTogether } from '../src/spec/files.js';
import {
  artifactFileName,
  artifactPathIn,
  formatId,
  hldFolderName,
  hldOf,
  hldRoot,
  nextId,
  parseId,
  resolveId,
  scanArtifacts,
} from '../src/spec/store.js';
import { templateDef } from '../src/templates/registry.js';

let dir: string;
let root: string;
const touch = (rel: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), '');
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kodi-store-'));
  root = join(dir, 'docs', 'hld');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('ids and names', () => {
  it('formats an ID per kind, four digits', () => {
    expect(formatId('hld', 1)).toBe('HLD-0001');
    expect(formatId('ticket', 12)).toBe('TASK-0012');
  });

  it('reads an ID in any case, padded or not', () => {
    expect(parseId('prd-3')).toEqual({ id: 'PRD-0003', kind: 'prd', number: 3 });
    expect(parseId(' TASK-0012 ')).toEqual({ id: 'TASK-0012', kind: 'ticket', number: 12 });
    expect(parseId('KODI-001')).toBeUndefined();
    expect(parseId('PRD-12345')).toBeUndefined();
    expect(parseId('prd')).toBeUndefined();
  });

  it('names the HLD folder and each file after the number and the slug', () => {
    expect(hldFolderName(1, 'billing')).toBe('0001-billing');
    expect(artifactFileName('hld', 1, 'billing')).toBe('hld-0001-billing.md');
    expect(artifactFileName('ticket', 12, 'opt-in')).toBe('task-0012-opt-in.md');
    const folder = join(root, '0001-billing');
    expect(artifactPathIn(folder, 'hld', 1, 'billing')).toBe(join(folder, 'hld-0001-billing.md'));
    expect(artifactPathIn(folder, 'prd', 3, 'opt-in')).toBe(
      join(folder, 'prds', 'prd-0003-opt-in.md'),
    );
    expect(artifactPathIn(folder, 'fdd', 2, 'flow')).toBe(join(folder, 'fdds', 'fdd-0002-flow.md'));
    expect(artifactPathIn(folder, 'adr', 7, 'queue')).toBe(
      join(folder, 'adrs', 'adr-0007-queue.md'),
    );
    expect(artifactPathIn(folder, 'ticket', 12, 'opt-in')).toBe(
      join(folder, 'tickets', 'task-0012-opt-in.md'),
    );
  });
});

describe('the HLD folders', () => {
  beforeEach(() => {
    touch('0001-billing/hld-0001-billing.md');
    touch('0001-billing/prds/prd-0001-invoices.md');
    touch('0001-billing/adrs/adr-0001-ledger.md');
    touch('0001-billing/tickets/task-0001-invoice-table.md');
    touch('0002-notifications/hld-0002-notifications.md');
    touch('0002-notifications/prds/prd-0002-opt-in.md');
    touch('0002-notifications/fdds/fdd-0001-opt-in-flow.md');
    touch('0002-notifications/adrs/adr-0002-queue.md');
    touch('0002-notifications/tickets/task-0002-opt-in.md');
  });

  it('finds every artifact, with its kind, number, slug and HLD folder', () => {
    const all = scanArtifacts(root);
    expect(all.map((a) => a.id)).toEqual([
      'HLD-0001',
      'PRD-0001',
      'ADR-0001',
      'TASK-0001',
      'HLD-0002',
      'PRD-0002',
      'FDD-0001',
      'ADR-0002',
      'TASK-0002',
    ]);
    expect(all.find((a) => a.id === 'FDD-0001')).toEqual({
      id: 'FDD-0001',
      kind: 'fdd',
      number: 1,
      slug: 'opt-in-flow',
      path: join(root, '0002-notifications', 'fdds', 'fdd-0001-opt-in-flow.md'),
      hldFolder: join(root, '0002-notifications'),
    });
  });

  it('ignores what is not an artifact file', () => {
    touch('0001-billing/prds/notes.md');
    touch('0001-billing/prds/prd-3-short.md');
    touch('0001-billing/prds/adr-0009-wrong-folder.md');
    touch('README.md');
    touch('drafts/hld-0009-x.md');
    expect(scanArtifacts(root)).toHaveLength(9);
  });

  it('resolves an ID to its file whatever folder holds it', () => {
    expect(resolveId(root, 'adr-2')?.path).toBe(
      join(root, '0002-notifications', 'adrs', 'adr-0002-queue.md'),
    );
    expect(resolveId(root, 'PRD-0009')).toBeUndefined();
    expect(resolveId(root, 'not an id')).toBeUndefined();
  });

  it('names the HLD that owns an artifact', () => {
    expect(hldOf(root, resolveId(root, 'TASK-0002')!)?.id).toBe('HLD-0002');
    expect(hldOf(root, resolveId(root, 'HLD-0001')!)?.id).toBe('HLD-0001');
  });

  it('numbers each kind across every HLD folder', () => {
    expect(nextId(root, 'hld')).toBe('HLD-0003');
    expect(nextId(root, 'prd')).toBe('PRD-0003');
    expect(nextId(root, 'fdd')).toBe('FDD-0002');
    expect(nextId(root, 'adr')).toBe('ADR-0003');
    expect(nextId(root, 'ticket')).toBe('TASK-0003');
    touch('0001-billing/adrs/adr-0007-broker.md');
    expect(nextId(root, 'adr')).toBe('ADR-0008');
  });

  it('counts an HLD folder that has no HLD file yet', () => {
    mkdirSync(join(root, '0005-empty'));
    expect(nextId(root, 'hld')).toBe('HLD-0006');
  });
});

describe('a project with nothing yet', () => {
  it('starts every kind at 0001', () => {
    expect(scanArtifacts(root)).toEqual([]);
    for (const kind of ['hld', 'prd', 'fdd', 'adr', 'ticket'] as const) {
      expect(nextId(root, kind)).toMatch(/-0001$/);
    }
  });

  it('does not count the folders kodi 1.x left behind', () => {
    mkdirSync(join(dir, 'docs', 'kodi-v1', 'adr'), { recursive: true });
    writeFileSync(join(dir, 'docs', 'kodi-v1', 'adr', '0007-adr-0007-old.md'), '');
    expect(nextId(root, 'adr')).toBe('ADR-0001');
  });

  it('reads the hld folder from the project config', () => {
    expect(hldRoot(dir)).toBe(join(dir, 'docs', 'hld'));
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\npaths:\n  hld: specs\n');
    expect(hldRoot(join(dir, '.claude'))).toBe(join(dir, 'specs'));
  });
});

describe('writing several files as one', () => {
  let files: string[];
  const read = () => files.map((f) => readFileSync(f, 'utf-8'));
  const group = (rename?: (from: string, to: string) => void) =>
    writeFilesTogether(
      files.map((path, i) => ({ path, content: `new ${i}` })),
      { rename },
    );
  const failure = (run: () => void): GroupWriteError => {
    try {
      run();
    } catch (e) {
      return e as GroupWriteError;
    }
    throw new Error('it did not fail');
  };
  beforeEach(() => {
    files = ['a.md', 'b.md', 'c.md'].map((name) => join(dir, name));
    files.forEach((f, i) => writeFileSync(f, `old ${i}`));
  });

  it('replaces every file, in the order given', () => {
    const order: string[] = [];
    group((from, to) => {
      order.push(to);
      renameSync(from, to);
    });
    expect(order).toEqual(files);
    expect(read()).toEqual(['new 0', 'new 1', 'new 2']);
    expect(readdirSync(dir)).toEqual(['a.md', 'b.md', 'c.md']);
  });

  it('puts back what it replaced when a later one fails, and leaves no temporary file', () => {
    const e = failure(() =>
      group((from, to) => {
        if (to === files[2]) throw new Error('disk full');
        renameSync(from, to);
      }),
    );
    expect(e).toMatchObject({ path: files[2], reason: 'disk full', unrestored: [] });
    expect(read()).toEqual(['old 0', 'old 1', 'old 2']);
    expect(readdirSync(dir)).toEqual(['a.md', 'b.md', 'c.md']);
  });

  it('names what it could not put back', () => {
    let renames = 0;
    const e = failure(() =>
      group((from, to) => {
        if (++renames > 2) throw new Error('disk full');
        renameSync(from, to);
      }),
    );
    expect(e.unrestored).toEqual([files[1], files[0]]);
  });

  it('changes nothing when a new content cannot be prepared', () => {
    files.push(join(dir, 'gone.md'));
    const e = failure(() => group());
    expect(e).toMatchObject({ path: files[3], unrestored: [] });
    files.pop();
    expect(read()).toEqual(['old 0', 'old 1', 'old 2']);
    expect(readdirSync(dir)).toEqual(['a.md', 'b.md', 'c.md']);
  });
});

describe('the front matter of a file', () => {
  it('is replaced with the body left byte for byte, line endings included', () => {
    touch('0001-billing/adrs/adr-0001-queue.md');
    const file = join(root, '0001-billing/adrs/adr-0001-queue.md');
    const body = '\r\n# Queue\r\n\r\nOne line\nand another  \r\n\r\n\r\n';
    writeFileSync(file, `---\r\nid: ADR-0001\r\nstatus: review\r\n---\r\n${body}`);
    const adr = mustGet(loadIndex(root), 'ADR-0001');
    writeFrontMatter(adr, templateDef('adr', 'full'), { ...adr.stored, status: 'approved' });
    expect(readFileSync(file, 'utf-8')).toBe(
      `---\r\nid: ADR-0001\r\nstatus: approved\r\n---\r\n${body}`,
    );
  });
});
