import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { artifactModel, boardModel, documentsModel } from '../src/board-data.js';
import { LocalTicketProvider } from '../src/providers/local.js';
import { createKodiServer, registerProject } from '../src/server.js';
import { artifactPathIn } from '../src/spec/store.js';
import { templateDef } from '../src/templates/registry.js';
import { renderArtifact, type ArtifactDocument } from '../src/templates/render.js';
import { sample } from './helpers/sample.js';
import { AUTHOR, specProject } from './helpers/spec-project.js';
import { draftWithSubTasks, inOldShape, ticketDraft } from './helpers/ticket-draft.js';

let p: ReturnType<typeof specProject>;
let hld: string;
let prd: string;

beforeEach(() => {
  p = specProject();
  hld = p.approvedHld();
  prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
  p.approve(prd);
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

describe('the board of a project', () => {
  it('puts each ticket in the column of its status, with what the board shows of it', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    await tickets.create(ticketDraft({ name: 'Second', depends_on: ['TASK-0001'] }), {
      hld,
      author: AUTHOR,
    });
    await tickets.start('TASK-0001');
    await tickets.setSubTask('TASK-0001', 'ST-01', 'done');
    await tickets.create(ticketDraft({ name: 'Third' }), { hld, author: AUTHOR });
    await tickets.addDependencies('TASK-0001', ['TASK-0003']);
    p.write(
      'TASK-0001',
      p.read('TASK-0001').replace('| ST-01 | todo |', '| ST-01 | promoted to TASK-0003 |'),
    );
    await tickets.linkPr('TASK-0001', 'https://dev.azure.com/acme/pr/42');

    const model = await boardModel(p.dir);
    expect(model.provider).toBe('local');
    expect(model.error).toBeUndefined();
    expect(model.columns.map((c) => [c.status, c.tickets.map((t) => t.key)])).toEqual([
      ['Pending', ['TASK-0002', 'TASK-0003']],
      ['In progress', ['TASK-0001']],
      ['To review', []],
      ['Done', []],
    ]);
    expect(model.columns[1].tickets[0]).toEqual({
      key: 'TASK-0001',
      name: 'Channel opt-in',
      status: 'In progress',
      hld: 'HLD-0001',
      dependsOn: ['TASK-0003'],
      derivedFrom: ['PRD-0001'],
      relatedAdrs: [],
      what: 'Per-channel opt-in',
      why: 'Users want fewer notifications',
      inScope: ['Opt-in per channel'],
      outOfScope: ['Quiet hours'],
      acceptanceCriteria: [
        'PRD-0001#FR-01: a user opts in per channel',
        'Regression: tests/notifications/ pass',
        'Linter passes on the changed paths',
      ],
      subTasks: [
        {
          id: 'ST-01',
          subTask: 'Add the channel_opt_in table',
          dependsOn: [],
          status: 'done',
          notes: 'backend/migrations/ (new)',
        },
        {
          id: 'ST-02',
          subTask: 'Build the opt-in screen',
          dependsOn: ['ST-01'],
          status: 'promoted to TASK-0003',
        },
      ],
      technicalNotes: ['Pattern: backend/app/preferences/use_cases.py'],
      pr: 'https://dev.azure.com/acme/pr/42',
      cited: [
        { id: 'HLD-0001', name: 'Notifications', status: 'approved' },
        { id: 'PRD-0001', name: 'Opt-in', status: 'approved' },
      ],
      slug: 'channel-opt-in',
      author: AUTHOR,
      created: expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)$/),
    });
  });

  it('says what each sub task depends on, the one before it in a table without the column', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    const draft = draftWithSubTasks([
      { subTask: 'One', dependsOn: [] },
      { subTask: 'Two', dependsOn: [] },
      { subTask: 'Three', dependsOn: ['ST-02', 'ST-01'] },
    ]);
    await tickets.create(draft, { hld, author: AUTHOR });
    const shown = async () =>
      (await boardModel(p.dir)).columns[0].tickets[0].subTasks.map((s) => s.dependsOn);
    expect(await shown()).toEqual([[], [], ['ST-02', 'ST-01']]);

    const text = p.read('TASK-0001');
    p.write('TASK-0001', inOldShape(text));
    expect(await shown()).toEqual([[], ['ST-01'], ['ST-02']]);

    // Edited by hand: what is no sub task ID is dropped, an ID the table lacks is kept.
    p.write(
      'TASK-0001',
      text.replace('| Two | none |', '| Two |  |').replace('ST-02, ST-01', 'ST-09, soon, ST-01,'),
    );
    expect(await shown()).toEqual([[], [], ['ST-09', 'ST-01']]);
  });

  it('cites each document a ticket names once, in planning, origin, ADR and text order', async () => {
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    const unused = p.create({ kind: 'adr', type: 'full', name: 'Broker', from: [hld] });
    for (const id of [adr, fdd, unused]) p.approve(id);
    const draft = ticketDraft({ related_adrs: [adr] });
    const sections = draft.sections as Record<string, any>;
    sections.description = { what: `Follow ${fdd} and ${prd}#FR-02`, why: `${hld} asks for it` };
    sections.scope = { inScope: [`Only ${adr}`], outOfScope: ['PRD-0099 is not here'] };
    sections.acceptanceCriteria = [`${fdd}#FR-01: flows`, 'TASK-0002 is a ticket, not a document'];
    sections.technicalNotes = ['ADR-0042 is unknown', `${fdd} again`];
    sections.subTasks[0].notes = `parallel: see ${fdd}#BR-01 and ${unused}`;
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(draft, { hld, author: AUTHOR });

    const [ticket] = (await boardModel(p.dir)).columns[0].tickets;
    expect(ticket.cited).toEqual([
      { id: hld, name: 'Notifications', status: 'approved' },
      { id: prd, name: 'Opt-in', status: 'approved' },
      { id: adr, name: 'Queue', status: 'approved' },
      { id: fdd, name: 'Flow', status: 'approved' },
      { id: unused, name: 'Broker', status: 'approved' },
    ]);
    // Only the ID, name and status of each document travel, never its body.
    for (const c of ticket.cited) expect(Object.keys(c).sort()).toEqual(['id', 'name', 'status']);
  });

  it.each(['amended', 'superseded', 'deprecated'])(
    'gives a cited document that is %s its ID, name and status only',
    async (status) => {
      await new LocalTicketProvider(p.dir).create(ticketDraft(), { hld, author: AUTHOR });
      p.write(
        prd,
        p
          .read(prd)
          .replace(/^status: .*$/m, `status: ${status}`)
          .replace(/^superseded_by:.*$/m, 'superseded_by: PRD-0002\namended_by:\n  - PRD-0003'),
      );
      const [ticket] = (await boardModel(p.dir)).columns[0].tickets;
      expect(ticket.cited).toContainEqual({ id: prd, name: 'Opt-in', status });
    },
  );

  it('leaves out a document ID the project does not hold', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    const [view] = tickets.fileViews();
    writeFileSync(
      view.path,
      readFileSync(view.path, 'utf8')
        .replace(/derived_from:\n(?:\s+- .*\n)+/, 'derived_from:\n  - PRD-0099\n')
        .replaceAll('PRD-0001', 'PRD-0099'),
    );
    const [ticket] = (await boardModel(p.dir)).columns[0].tickets;
    expect(ticket.derivedFrom).toEqual(['PRD-0099']);
    expect(ticket.acceptanceCriteria[0]).toMatch(/^PRD-0099#FR-01/);
    expect(ticket.cited).toEqual([{ id: hld, name: 'Notifications', status: 'approved' }]);
  });

  it('still loads the board, citing nothing, when a document cannot be read', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    const docs = join(p.dir, 'docs');
    const file = readdirSync(docs, { recursive: true, encoding: 'utf8' }).find((f) =>
      /prd-0001[^/]*\.md$/.test(f),
    );
    expect(file).toBeDefined();
    // A folder under the document's file name: no reader gets past it, root included.
    const path = join(docs, file!);
    rmSync(path);
    mkdirSync(path);
    const model = await boardModel(p.dir);
    expect(model.error).toBeUndefined();
    const [ticket] = model.columns[0].tickets;
    expect(ticket.key).toBe('TASK-0001');
    expect(ticket.cited).toEqual([]);
  });

  it('leaves out slug, author and created when the ticket does not carry them', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    const [view] = tickets.fileViews();
    writeFileSync(
      view.path,
      readFileSync(view.path, 'utf8').replace(/^(?:slug|author|created): .*\n/gm, ''),
    );
    const [ticket] = (await boardModel(p.dir)).columns[0].tickets;
    expect(ticket.key).toBe('TASK-0001');
    expect(ticket).not.toHaveProperty('slug');
    expect(ticket).not.toHaveProperty('author');
    expect(ticket).not.toHaveProperty('created');
  });

  it('includes Done tickets, and is four empty columns for a project with none', async () => {
    expect((await boardModel(p.dir)).columns.map((c) => c.tickets.length)).toEqual([0, 0, 0, 0]);
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    await tickets.setStatus('TASK-0001', 'Done');
    expect((await boardModel(p.dir)).columns[3].tickets.map((t) => t.key)).toEqual(['TASK-0001']);
  });

  it('shows who approved a local ticket and when, and nothing for one without them', async () => {
    const tickets = new LocalTicketProvider(p.dir);
    await tickets.create(ticketDraft(), { hld, author: AUTHOR });
    await tickets.create(ticketDraft({ name: 'Second' }), { hld, author: AUTHOR });
    const [approved] = tickets.fileViews().filter((t) => t.key === 'TASK-0001');
    writeFileSync(
      approved.path,
      readFileSync(approved.path, 'utf8').replace(
        /^---\n/,
        '---\napproved_by: Ada Lovelace <ada@example.com>\napproved_at: 2026-12-30 10:00 (UTC+00:00)\n',
      ),
    );

    const [first, second] = (await boardModel(p.dir)).columns[0].tickets;
    expect(first).toMatchObject({
      key: 'TASK-0001',
      approvedBy: 'Ada Lovelace <ada@example.com>',
      approvedAt: '2026-12-30 10:00 (UTC+00:00)',
    });
    expect(second.key).toBe('TASK-0002');
    expect(second).not.toHaveProperty('approvedBy');
    expect(second).not.toHaveProperty('approvedAt');
  });

  it('still shows the tickets when the remote board cannot be reached, and says why', async () => {
    // A project whose board is on Azure DevOps, with one ticket file naming its issue.
    writeFileSync(
      join(p.dir, '.claude', 'kodi-dev.yaml'),
      'provider: azure\norganization: https://dev.azure.invalid/none\nproject: None\n',
    );
    const def = templateDef('ticket', 'task', 'azure');
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const path = artifactPathIn(p.get(hld).hldFolder, 'ticket', 1, 'sample-slug');
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      renderArtifact(
        {
          ...doc,
          frontMatter: {
            ...doc.frontMatter,
            depends_on: [],
            azure: { work_item: 1196 },
            approved_by: 'Ada Lovelace <ada@example.com>',
            approved_at: '2026-12-30 10:00 (UTC+00:00)',
          },
        },
        def,
        [...new Set([...def.frontMatterFields, 'approved_by', 'approved_at'])],
      ),
    );
    expect(readFileSync(path, 'utf8')).toMatch(/^approved_by: /m);
    // No `az` on the PATH: Boards cannot be asked where the ticket stands.
    const before = process.env.PATH;
    process.env.PATH = '';
    try {
      const model = await boardModel(p.dir);
      expect(model.provider).toBe('azure');
      expect(model.error).toMatch(/az boards query/);
      expect(model.columns[0].tickets.map((t) => [t.key, t.workItem])).toEqual([
        ['TASK-0001', 1196],
      ]);
      // An Azure DevOps ticket shows no approver, whatever its file holds.
      expect(model.columns[0].tickets[0]).not.toHaveProperty('approvedBy');
      expect(model.columns[0].tickets[0]).not.toHaveProperty('approvedAt');
    } finally {
      process.env.PATH = before;
    }
  });
});

describe('the board of a project on Azure DevOps', () => {
  // Writes an Azure DevOps ticket file, leaving out the front matter keys in `omit`.
  const writeTicket = (n: number, omit: string[] = []) => {
    const def = templateDef('ticket', 'task', 'azure');
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const path = artifactPathIn(p.get(hld).hldFolder, 'ticket', n, `sample-${n}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(
      path,
      renderArtifact(
        {
          ...doc,
          frontMatter: {
            ...doc.frontMatter,
            id: `TASK-000${n}`,
            depends_on: [],
            azure: { work_item: 1000 + n },
          },
        },
        def,
        def.frontMatterFields.filter((f) => !omit.includes(f)),
      ),
    );
  };

  it('carries the cited documents and the slug, author and created each ticket holds', async () => {
    writeFileSync(
      join(p.dir, '.claude', 'kodi-dev.yaml'),
      'provider: azure\norganization: https://dev.azure.invalid/none\nproject: None\n',
    );
    writeTicket(1);
    writeTicket(2, ['slug', 'author', 'created']);
    const before = process.env.PATH;
    process.env.PATH = '';
    try {
      const model = await boardModel(p.dir);
      expect(model.provider).toBe('azure');
      const [full, bare] = model.columns[0].tickets;
      expect(full).toMatchObject({
        key: 'TASK-0001',
        slug: 'sample-slug',
        author: 'Ada Lovelace <ada@example.com>',
        created: '2026-12-27 14:30 (UTC-03:00)',
      });
      // The file names ADR-0001 too, which the project does not hold.
      expect(full.relatedAdrs).toEqual(['ADR-0001']);
      expect(full.cited).toEqual([
        { id: hld, name: 'Notifications', status: 'approved' },
        { id: prd, name: 'Opt-in', status: 'approved' },
      ]);
      expect(bare.key).toBe('TASK-0002');
      expect(bare).not.toHaveProperty('slug');
      expect(bare).not.toHaveProperty('author');
      expect(bare).not.toHaveProperty('created');
      expect(bare.cited).toEqual(full.cited);
    } finally {
      process.env.PATH = before;
    }
  });
});

describe('the documents of a project', () => {
  it('nests what derives from each HLD under the artifact it derives from', () => {
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [fdd, hld] });
    const direct = p.create({ kind: 'adr', type: 'full', name: 'Broker', from: [hld] });
    const other = p.create({ kind: 'hld', type: 'module', name: 'Billing' });

    const { hlds } = documentsModel(p.dir);
    expect(hlds.map((h) => [h.id, h.name, h.type, h.status, h.tickets])).toEqual([
      [hld, 'Notifications', 'feature', 'approved', 0],
      [other, 'Billing', 'module', 'draft', 0],
    ]);
    const tree = (n: { id: string; children: unknown[] }): unknown =>
      n.children.length ? [n.id, (n.children as (typeof n)[]).map(tree)] : n.id;
    expect(tree(hlds[0])).toEqual([hld, [[prd, [[fdd, [adr]]]], direct]]);
    expect(hlds[1].children).toEqual([]);

    const queue = hlds[0].children[0].children[0].children[0];
    expect(queue).toMatchObject({
      id: adr,
      kind: 'adr',
      type: 'lightweight',
      name: 'Queue',
      status: 'draft',
      openQuestions: 0,
      alsoFrom: [hld],
    });
  });

  it.each(['amended', 'superseded', 'deprecated'])(
    'keeps a document that is %s in the tree, with its status',
    (status) => {
      p.write(prd, p.read(prd).replace(/^status: .*$/m, `status: ${status}`));
      expect(documentsModel(p.dir).hlds[0].children).toMatchObject([{ id: prd, status }]);
    },
  );

  it('counts the tickets of each planning and the open questions of each document', async () => {
    await new LocalTicketProvider(p.dir).create(ticketDraft(), { hld, author: AUTHOR });
    const draft = p.create({ kind: 'prd', type: 'general', name: 'Later', from: [hld] });
    p.fill(draft, { openQuestions: [{ question: 'Which channels?', owner: '', due: '' }] });
    const [planning] = documentsModel(p.dir).hlds;
    expect(planning.tickets).toBe(1);
    expect(planning.children.find((c) => c.id === draft)?.openQuestions).toBe(1);
  });
});

describe('one document whole', () => {
  it('lists the front matter line by line, marking each value that names a document', () => {
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.write(prd, p.read(prd).replace('related_adrs: []', `related_adrs:\n  - ${adr}`));
    const view = artifactModel(p.dir, prd)!;
    expect(view).toMatchObject({ id: prd, kind: 'prd', type: 'feature', name: 'Opt-in' });
    const line = (key: string) => view.frontMatter.find((l) => l.key === key)?.values;
    expect(line('id')).toEqual([{ text: prd }]);
    expect(line('derived_from')).toEqual([{ text: hld, id: hld }]);
    expect(line('related_adrs')).toEqual([{ text: adr, id: adr }]);
    expect(line('superseded_by')).toEqual([]);
    expect(line('status')).toEqual([{ text: 'approved' }]);
    expect(view.known.sort()).toEqual([adr, hld, prd].sort());
  });

  it('hands over the links and the reason of a document, each ID it holds marked', () => {
    const create = (name: string) => p.create({ kind: 'prd', type: 'feature', name, from: [hld] });
    const first = create('First');
    const second = create('Second');
    p.write(
      prd,
      p
        .read(prd)
        .replace(/^status: .*$/m, 'status: amended')
        .replace(
          /^superseded_by:.*$/m,
          [
            `superseded_by: ${first}`,
            `supersedes:\n  - ${first}\n  - PRD-0099`,
            `amended_by:\n  - ${first}\n  - ${second}`,
            `amends: ${second}`,
            'deprecated_reason: The channel was closed',
          ].join('\n'),
        ),
    );
    const view = artifactModel(p.dir, prd)!;
    expect(view.status).toBe('amended');
    expect(view.frontMatter.slice(-5)).toEqual([
      { key: 'superseded_by', values: [{ text: first, id: first }] },
      { key: 'supersedes', values: [{ text: first, id: first }, { text: 'PRD-0099' }] },
      {
        key: 'amended_by',
        values: [
          { text: first, id: first },
          { text: second, id: second },
        ],
      },
      { key: 'amends', values: [{ text: second, id: second }] },
      { key: 'deprecated_reason', values: [{ text: 'The channel was closed' }] },
    ]);
  });

  it('cuts the body into its sections, the title left out', () => {
    const view = artifactModel(p.dir, prd)!;
    expect(view.sections[0].heading).toBe('Skeleton');
    expect(view.sections.map((s) => s.heading)).toContain('1. Overview');
    const overview = view.sections.find((s) => s.heading === '1. Overview')!;
    expect(overview.blocks[0]).toMatchObject({ type: 'table', header: ['Item', 'Description'] });
  });

  it('is undefined for an ID that names no document, or names a ticket', async () => {
    expect(artifactModel(p.dir, 'PRD-0099')).toBeUndefined();
    expect(artifactModel(p.dir, '../../etc/passwd')).toBeUndefined();
    await new LocalTicketProvider(p.dir).create(ticketDraft(), { hld, author: AUTHOR });
    expect(artifactModel(p.dir, 'TASK-0001')).toBeUndefined();
  });
});

describe('the kodi server hands both to the board as JSON', () => {
  let server: http.Server;
  let port: number;
  let home: string;

  const get = (path: string, host?: string) =>
    new Promise<{ status: number; body: any }>((done, fail) => {
      http
        .get(
          { host: '127.0.0.1', port, path, headers: { host: host ?? `127.0.0.1:${port}` } },
          (res) => {
            let body = '';
            res.setEncoding('utf-8');
            res.on('data', (c) => (body += c));
            res.on('end', () => {
              let parsed: unknown = body;
              try {
                parsed = JSON.parse(body);
              } catch {
                /* not JSON: keep the text */
              }
              done({ status: res.statusCode ?? 0, body: parsed });
            });
          },
        )
        .on('error', fail);
    });

  beforeEach(async () => {
    home = mkdtempSync(join(tmpdir(), 'kodi-home-'));
    process.env.KODI_HOME = home;
    registerProject(p.dir);
    server = createKodiServer('9.9.9');
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    port = (server.address() as AddressInfo).port;
  });
  afterEach(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    delete process.env.KODI_HOME;
    rmSync(home, { recursive: true, force: true });
  });

  it('serves the board and the documents of a registered project', async () => {
    const slug = Object.keys(
      JSON.parse(readFileSync(join(home, 'projects.json'), 'utf-8')).projects,
    )[0];
    const board = await get(`/__kodi/projects/${slug}/board.json`);
    expect(board.status).toBe(200);
    expect(board.body.columns.map((c: { status: string }) => c.status)).toEqual([
      'Pending',
      'In progress',
      'To review',
      'Done',
    ]);
    const documents = await get(`/__kodi/projects/${slug}/documents.json`);
    expect(documents.status).toBe(200);
    expect(documents.body.hlds.map((h: { id: string }) => h.id)).toEqual([hld]);
  });

  it('serves one document whole, and 404 for one it does not have', async () => {
    const slug = Object.keys(
      JSON.parse(readFileSync(join(home, 'projects.json'), 'utf-8')).projects,
    )[0];
    const one = await get(`/__kodi/projects/${slug}/documents/${prd}.json`);
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: prd, name: 'Opt-in', status: 'approved' });
    const missing = await get(`/__kodi/projects/${slug}/documents/PRD-0099.json`);
    expect(missing).toEqual({
      status: 404,
      body: { error: 'no document "PRD-0099" in this project' },
    });
    expect((await get(`/__kodi/projects/${slug}/documents/..%2F..%2Fetc.json`)).status).toBe(404);
  });

  it('is 404 for a project it does not know, and answers only on its own address', async () => {
    expect((await get('/__kodi/projects/nobody/board.json')).status).toBe(404);
    expect((await get('/__kodi/projects/..%2F..%2Fetc/board.json')).status).toBe(404);
    expect((await get('/__kodi/projects/nobody/board.json', 'evil.example')).status).toBe(421);
  });
});
