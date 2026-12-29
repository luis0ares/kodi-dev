// What the board loads from its kodi server: only the fields the model names, in the
// fixed column order, and never an exception.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyBoard, loadBoard, loadDocuments, toBoardModel, toDocumentsModel } from '@/lib/data';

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
  subTasks: [{ id: 'ST-01', subTask: 'Add the table', status: 'done', notes: 'migrations/' }],
  technicalNotes: ['Pattern: preferences'],
  pr: '42',
  workItem: 1196,
  iteration: 'Sprint 12',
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
    expect(toBoardModel({ columns: [{ status: 'Pending', tickets: [TICKET] }] }).columns[0].tickets[0])
      .toEqual(TICKET);
  });

  it('takes the status from the column, and drops what the model does not name', () => {
    const [ticket] = toBoardModel({
      columns: [
        {
          status: 'To review',
          tickets: [{ ...TICKET, status: 'Done', author: 'x', frontMatter: { secret: 1 } }],
        },
      ],
    }).columns[2].tickets;
    expect(ticket.status).toBe('To review');
    expect(ticket).not.toHaveProperty('author');
    expect(ticket).not.toHaveProperty('frontMatter');
  });

  it('survives an answer of the wrong shape', () => {
    for (const raw of [null, 'x', 42, [], { columns: 'no' }, { columns: [null, { tickets: 7 }] }]) {
      expect(toBoardModel(raw)).toEqual(emptyBoard());
    }
    const [ticket] = toBoardModel({
      columns: [{ status: 'Pending', tickets: [{ key: 'TASK-0001', dependsOn: [1, 'TASK-0002'] }, {}] }],
    }).columns[0].tickets;
    expect(ticket).toMatchObject({ key: 'TASK-0001', name: 'TASK-0001', dependsOn: ['TASK-0002'] });
  });

  it('carries the reason statuses could not be read', () => {
    expect(toBoardModel({ columns: [], error: 'az: not logged in' }).error).toBe('az: not logged in');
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
      hlds: [{ ...node('HLD-0001', [{ name: 'no id' }, node('PRD-0001')]), path: '/etc/passwd' }, {}],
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

describe('loading from the kodi server', () => {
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
