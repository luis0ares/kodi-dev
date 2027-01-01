// What the board loads from its kodi server: only the fields the model names, in the
// fixed column order, and never an exception.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emptyBoard,
  loadArtifact,
  loadBoard,
  loadDocuments,
  loadShell,
  toArtifactView,
  toShellModel,
  toBoardModel,
  toDocumentsModel,
} from '@/lib/data';

const ORIGINAL_URL = process.env.KODI_SERVER_URL;

const TICKET = {
  key: 'TASK-0001',
  name: 'Channel opt-in',
  status: 'Pending',
  hld: 'HLD-0001',
  dependsOn: ['TASK-0002'],
  derivedFrom: ['PRD-0001'],
  relatedAdrs: ['ADR-0001'],
  what: 'Per-channel opt-in',
  why: 'Fewer notifications',
  inScope: ['Opt-in'],
  outOfScope: ['Quiet hours'],
  acceptanceCriteria: ['A user opts in'],
  subTasks: [
    { id: 'ST-01', subTask: 'Add the table', dependsOn: [], status: 'done', notes: 'migrations/' },
    { id: 'ST-02', subTask: 'Seed the table', dependsOn: ['ST-01'], status: 'todo' },
  ],
  technicalNotes: ['Pattern: preferences'],
  pr: '42',
  workItem: 1196,
  iteration: 'Sprint 12',
  approvedBy: 'Ada Lovelace <ada@example.com>',
  approvedAt: '2026-12-30 10:00 (UTC+00:00)',
  cited: [
    { id: 'HLD-0001', name: 'Notifications', status: 'approved' },
    { id: 'PRD-0001', name: 'Opt-in', status: 'review' },
  ],
  slug: 'channel-opt-in',
  author: 'Ada Lovelace <ada@example.com>',
  created: '2026-12-30 09:00 (UTC+00:00)',
};

const answer = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  process.env.KODI_SERVER_URL = 'http://127.0.0.1:41000';
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIGINAL_URL === undefined) delete process.env.KODI_SERVER_URL;
  else process.env.KODI_SERVER_URL = ORIGINAL_URL;
});

describe('toBoardModel', () => {
  it('always has the four columns in the fixed order, whatever the answer holds', () => {
    const model = toBoardModel({
      columns: [
        { status: 'Done', tickets: [{ ...TICKET, key: 'TASK-0009' }] },
        { status: 'Pending', tickets: [TICKET] },
        { status: 'Blocked', tickets: [{ ...TICKET, key: 'TASK-0007' }] },
      ],
    });
    expect(model.columns.map((c) => c.status)).toEqual([
      'Pending',
      'In progress',
      'To review',
      'Done',
    ]);
    expect(model.columns.map((c) => c.tickets.map((t) => t.key))).toEqual([
      ['TASK-0001'],
      [],
      [],
      ['TASK-0009'],
    ]);
  });

  it('keeps every field the model names', () => {
    expect(
      toBoardModel({ columns: [{ status: 'Pending', tickets: [TICKET] }] }).columns[0].tickets[0],
    ).toEqual(TICKET);
  });

  it('takes the status from the column, and drops what the model does not name', () => {
    const [ticket] = toBoardModel({
      columns: [
        {
          status: 'To review',
          tickets: [{ ...TICKET, status: 'Done', owner: 'x', frontMatter: { secret: 1 } }],
        },
      ],
    }).columns[2].tickets;
    expect(ticket.status).toBe('To review');
    expect(ticket).not.toHaveProperty('owner');
    expect(ticket).not.toHaveProperty('frontMatter');
  });

  it('survives an answer of the wrong shape', () => {
    for (const raw of [null, 'x', 42, [], { columns: 'no' }, { columns: [null, { tickets: 7 }] }]) {
      expect(toBoardModel(raw)).toEqual(emptyBoard());
    }
    const [ticket] = toBoardModel({
      columns: [
        { status: 'Pending', tickets: [{ key: 'TASK-0001', dependsOn: [1, 'TASK-0002'] }, {}] },
      ],
    }).columns[0].tickets;
    expect(ticket).toMatchObject({ key: 'TASK-0001', name: 'TASK-0001', dependsOn: ['TASK-0002'] });
  });

  it("keeps each sub task's dependencies in order, dropping malformed ones", () => {
    const [ticket] = toBoardModel({
      columns: [
        {
          status: 'Pending',
          tickets: [
            {
              ...TICKET,
              subTasks: [
                { id: 'ST-03', dependsOn: ['ST-02', 7, null, '', ' ', { id: 'x' }, 'ST-01'] },
                { id: 'ST-04', dependsOn: 'ST-01' },
                { id: 'ST-05' },
              ],
            },
          ],
        },
      ],
    }).columns[0].tickets;
    expect(ticket.subTasks.map((s) => s.dependsOn)).toEqual([['ST-02', 'ST-01'], [], []]);
  });

  it('keeps the approver and date only when they are text', () => {
    const [kept, dropped] = toBoardModel({
      columns: [
        {
          status: 'Done',
          tickets: [TICKET, { ...TICKET, key: 'TASK-0002', approvedBy: 7, approvedAt: '' }],
        },
      ],
    }).columns[3].tickets;
    expect(kept).toMatchObject({
      approvedBy: 'Ada Lovelace <ada@example.com>',
      approvedAt: '2026-12-30 10:00 (UTC+00:00)',
    });
    expect(dropped).not.toHaveProperty('approvedBy');
    expect(dropped).not.toHaveProperty('approvedAt');
  });

  it('keeps slug, author and created only when they are text', () => {
    const [kept, dropped, absent] = toBoardModel({
      columns: [
        {
          status: 'Pending',
          tickets: [
            TICKET,
            { ...TICKET, key: 'TASK-0002', slug: 7, author: '', created: { at: 'noon' } },
            { key: 'TASK-0003' },
          ],
        },
      ],
    }).columns[0].tickets;
    expect(kept).toMatchObject({
      slug: 'channel-opt-in',
      author: 'Ada Lovelace <ada@example.com>',
      created: '2026-12-30 09:00 (UTC+00:00)',
    });
    for (const ticket of [dropped, absent]) {
      expect(ticket).not.toHaveProperty('slug');
      expect(ticket).not.toHaveProperty('author');
      expect(ticket).not.toHaveProperty('created');
    }
  });

  it('drops a malformed cited document and keeps the rest, never failing', () => {
    const [ticket] = toBoardModel({
      columns: [
        {
          status: 'Pending',
          tickets: [
            {
              ...TICKET,
              cited: [
                { id: 'PRD-0001', name: 'Opt-in', status: 'approved', body: 'secret' },
                { id: 'PRD-0001#FR-01', name: 'With a requirement', status: 'approved' },
                { id: 'TASK-0002', name: 'A ticket', status: 'Pending' },
                { id: 'prd-0002', name: 'Lower case', status: 'approved' },
                { id: 'ADR-0001', name: 3, status: 'approved' },
                { id: 'ADR-0002', name: 'No status' },
                { id: 'PRD-0001', name: 'Repeated', status: 'draft' },
                { id: 'FDD-0001', name: '', status: '' },
                null,
                'HLD-0001',
                7,
              ],
            },
          ],
        },
      ],
    }).columns[0].tickets;
    expect(ticket.cited).toEqual([
      { id: 'PRD-0001', name: 'Opt-in', status: 'approved' },
      { id: 'FDD-0001', name: '', status: '' },
    ]);
  });

  it('keeps only the ID, name and status of a cited document, its links left out', () => {
    const [ticket] = toBoardModel({
      columns: [
        {
          status: 'Pending',
          tickets: [
            {
              ...TICKET,
              cited: [
                { id: 'PRD-0001', name: 'Opt-in', status: 'amended', amendedBy: ['PRD-0002'] },
              ],
            },
          ],
        },
      ],
    }).columns[0].tickets;
    expect(ticket.cited).toEqual([{ id: 'PRD-0001', name: 'Opt-in', status: 'amended' }]);
  });

  it('has no cited documents when the answer carries none or not a list', () => {
    for (const cited of [undefined, null, 'PRD-0001', { id: 'PRD-0001' }, 3]) {
      const [ticket] = toBoardModel({
        columns: [{ status: 'Pending', tickets: [{ ...TICKET, cited }] }],
      }).columns[0].tickets;
      expect(ticket.cited).toEqual([]);
    }
  });

  it('carries the reason statuses could not be read', () => {
    expect(toBoardModel({ columns: [], error: 'az: not logged in' }).error).toBe(
      'az: not logged in',
    );
  });
});

describe('toDocumentsModel', () => {
  const node = (id: string, children: unknown[] = []) => ({
    id,
    kind: id.slice(0, 3).toLowerCase(),
    type: 'feature',
    name: `Name of ${id}`,
    status: 'approved',
    openQuestions: 0,
    alsoFrom: [],
    children,
  });

  it('keeps the tree of each planning', () => {
    const model = toDocumentsModel({
      hlds: [{ ...node('HLD-0001', [node('PRD-0001', [node('FDD-0001')])]), tickets: 3 }],
    });
    expect(model.hlds).toHaveLength(1);
    expect(model.hlds[0].tickets).toBe(3);
    expect(model.hlds[0].children[0].children[0].id).toBe('FDD-0001');
  });

  it('drops a node without an ID and fields the model does not name', () => {
    const model = toDocumentsModel({
      hlds: [
        { ...node('HLD-0001', [{ name: 'no id' }, node('PRD-0001')]), path: '/etc/passwd' },
        {},
      ],
    });
    expect(model.hlds).toHaveLength(1);
    expect(model.hlds[0].children.map((c) => c.id)).toEqual(['PRD-0001']);
    expect(model.hlds[0]).not.toHaveProperty('path');
    expect(model.hlds[0].tickets).toBe(0);
  });

  it('cuts a tree that nests without end', () => {
    let deep: unknown = node('ADR-0001');
    for (let i = 0; i < 40; i++) deep = node('PRD-0001', [deep]);
    let depth = 0;
    let at = toDocumentsModel({ hlds: [deep] }).hlds[0] as { children: unknown[] } | undefined;
    while (at?.children.length) {
      depth++;
      at = at.children[0] as { children: unknown[] };
    }
    expect(depth).toBeLessThan(20);
  });
});

describe('toArtifactView', () => {
  const RAW = {
    id: 'PRD-0001',
    kind: 'prd',
    type: 'feature',
    name: 'Opt-in',
    status: 'approved',
    openQuestions: 1,
    frontMatter: [
      { key: 'derived_from', values: [{ text: 'HLD-0001', id: 'HLD-0001' }] },
      { key: 'related_adrs', values: [{ text: 'ADR-0009', id: 'ADR-0009' }] },
      { key: 'author', values: [{ text: 'Ana', id: 'javascript:alert(1)' }] },
    ],
    sections: [
      {
        heading: '1. Overview',
        blocks: [
          { type: 'table', header: ['a', 7], rows: [['x', null]] },
          { type: 'html', html: '<script>' },
          { type: 'bullets', items: ['one'] },
        ],
      },
    ],
    known: ['HLD-0001', 'PRD-0001', 'not an id'],
  };

  it('keeps a link only on a value naming a known document ID', () => {
    const view = toArtifactView(RAW)!;
    expect(view.frontMatter.map((l) => l.values)).toEqual([
      [{ text: 'HLD-0001', id: 'HLD-0001' }],
      [{ text: 'ADR-0009' }],
      [{ text: 'Ana' }],
    ]);
    expect(view.known).toEqual(['HLD-0001', 'PRD-0001']);
  });

  it('rebuilds the blocks field by field and drops a kind it does not know', () => {
    expect(toArtifactView(RAW)!.sections[0].blocks).toEqual([
      { type: 'table', header: ['a', ''], rows: [['x', '']] },
      { type: 'bullets', items: ['one'] },
    ]);
  });

  it('refuses an answer that names no document', () => {
    expect(toArtifactView({ ...RAW, id: '../etc' })).toBeNull();
    expect(toArtifactView(null)).toBeNull();
  });
});

describe('toShellModel', () => {
  it('keeps each project with a name, its counts whole numbers, and the address', () => {
    expect(
      toShellModel({
        projects: [
          { slug: 'shop', root: '/secret/path', artifacts: 4, tickets: 2.7, documents: -1 },
          { slug: '', artifacts: 1 },
          'junk',
        ],
        address: '127.0.0.1:41000',
      }),
    ).toEqual({
      projects: [{ slug: 'shop', artifacts: 4, tickets: 2, documents: 0 }],
      address: '127.0.0.1:41000',
    });
    expect(toShellModel(null)).toEqual({ projects: [], address: '' });
  });
});

describe('loading from the kodi server', () => {
  it('asks for every project once, and has none when the server cannot say', async () => {
    const fetchMock = answer({ projects: [{ slug: 'shop', artifacts: 1 }], address: 'a' });
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadShell()).toEqual({
      projects: [{ slug: 'shop', artifacts: 1, tickets: 0, documents: 0 }],
      address: 'a',
    });
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:41000/__kodi/projects.json', {
      cache: 'no-store',
    });
    vi.stubGlobal('fetch', answer({ error: 'boom' }, 500));
    expect(await loadShell()).toEqual({ projects: [], address: '' });
  });

  it('asks for one document by ID, and only for an ID', async () => {
    const fetchMock = answer({ id: 'HLD-0001', name: 'Foundation', known: ['HLD-0001'] });
    vi.stubGlobal('fetch', fetchMock);
    const result = await loadArtifact('shop', 'HLD-0001');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:41000/__kodi/projects/shop/documents/HLD-0001.json',
      { cache: 'no-store' },
    );
    expect('artifact' in result && result.artifact.name).toBe('Foundation');
    expect(await loadArtifact('shop', '../board')).toEqual({
      error: '"../board" is not a document ID',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.stubGlobal('fetch', answer({ error: 'no document "HLD-0009" in this project' }, 404));
    expect(await loadArtifact('shop', 'HLD-0009')).toEqual({
      error: 'no document "HLD-0009" in this project',
    });
  });

  it('gives each correction of a document its own status, and none to one it cannot read', async () => {
    const known = ['PRD-0001', 'PRD-0002', 'PRD-0003', 'PRD-0004'];
    const linked = (id: string) => ({ text: id, id });
    const served: Record<string, unknown> = {
      'PRD-0001': {
        id: 'PRD-0001',
        status: 'amended',
        known,
        frontMatter: [
          { key: 'supersedes', values: [linked('PRD-0004')] },
          {
            key: 'amended_by',
            values: [linked('PRD-0002'), linked('PRD-0003'), linked('PRD-0004'), { text: 'PRD-0099' }],
          },
        ],
      },
      'PRD-0002': { id: 'PRD-0002', status: 'approved', known },
      'PRD-0003': { id: 'PRD-0003', status: 'draft', known },
    };
    const fetchMock = vi.fn(async (url: string) => {
      const body = served[/([A-Z]+-\d+)\.json$/.exec(url)![1]];
      return new Response(JSON.stringify(body ?? { error: 'gone' }), { status: body ? 200 : 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const result = await loadArtifact('shop', 'PRD-0001');
    expect('artifact' in result && result.artifact.frontMatter).toEqual([
      { key: 'supersedes', values: [linked('PRD-0004')] },
      {
        key: 'amended_by',
        values: [
          { ...linked('PRD-0002'), status: 'approved' },
          { ...linked('PRD-0003'), status: 'draft' },
          linked('PRD-0004'),
          { text: 'PRD-0099' },
        ],
      },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('asks the server that owns the board for the project', async () => {
    const fetchMock = answer({ columns: [{ status: 'Pending', tickets: [TICKET] }] });
    vi.stubGlobal('fetch', fetchMock);
    const model = await loadBoard('shop');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:41000/__kodi/projects/shop/board.json',
      { cache: 'no-store' },
    );
    expect(model.columns[0].tickets[0].key).toBe('TASK-0001');

    const docs = answer({ hlds: [] });
    vi.stubGlobal('fetch', docs);
    await loadDocuments('shop');
    expect(docs).toHaveBeenCalledWith(
      'http://127.0.0.1:41000/__kodi/projects/shop/documents.json',
      { cache: 'no-store' },
    );
  });

  it('answers with an empty model and the reason when the server says no', async () => {
    vi.stubGlobal('fetch', answer({ error: 'no project "x" on this kodi server' }, 404));
    expect(await loadBoard('x')).toEqual(emptyBoard('no project "x" on this kodi server'));
    expect(await loadDocuments('x')).toEqual({
      hlds: [],
      error: 'no project "x" on this kodi server',
    });
  });

  it('answers with an empty model when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('connect ECONNREFUSED');
      }),
    );
    expect(await loadBoard('shop')).toEqual(emptyBoard('connect ECONNREFUSED'));
  });

  it('asks nothing when it was started without its server', async () => {
    delete process.env.KODI_SERVER_URL;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect((await loadBoard('shop')).error).toMatch(/without its kodi server/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
