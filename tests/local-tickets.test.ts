import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalTicketProvider } from '../src/providers/local.js';
import { loadIndex, mustGet } from '../src/spec/artifacts.js';
import { lintArtifact } from '../src/spec/lint.js';
import { APPROVER, AUTHOR, specProject } from './helpers/spec-project.js';
import { draftWithSubTasks, inOldShape, ticketDraft } from './helpers/ticket-draft.js';

let p: ReturnType<typeof specProject>;
let provider: LocalTicketProvider;
let hld: string;
let prd: string;

beforeEach(() => {
  p = specProject();
  hld = p.approvedHld();
  prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
  p.approve(prd);
  provider = new LocalTicketProvider(p.dir);
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

const create = (over: Record<string, unknown> = {}, in_ = hld) =>
  provider.create(ticketDraft(over), { hld: in_, author: AUTHOR });
const lint = (key: string) => {
  const index = loadIndex(p.root);
  return lintArtifact(index, mustGet(index, key));
};

describe('creating a ticket', () => {
  it('writes it in the tickets folder of its HLD, Pending, from the draft', async () => {
    const t = await create();
    expect(t).toMatchObject({
      key: 'TASK-0001',
      name: 'Channel opt-in',
      status: 'Pending',
      slug: 'channel-opt-in',
      hld: 'HLD-0001',
      dependsOn: [],
    });
    expect(t.path).toBe(join(p.get(hld).hldFolder, 'tickets', 'task-0001-channel-opt-in.md'));
    expect(t.frontMatter).toEqual({
      id: 'TASK-0001',
      slug: 'channel-opt-in',
      name: 'Channel opt-in',
      artifact: 'ticket',
      type: 'task',
      status: 'Pending',
      author: AUTHOR,
      created: expect.stringMatching(/^\d{4}-\d{2}-\d{2} /),
      open_questions: 0,
      derived_from: ['PRD-0001'],
      related_adrs: [],
      depends_on: [],
    });
    expect(t.subTasks).toEqual([
      {
        id: 'ST-01',
        subTask: 'Add the channel_opt_in table',
        dependsOn: [],
        status: 'todo',
        notes: 'backend/migrations/ (new)',
      },
      { id: 'ST-02', subTask: 'Build the opt-in screen', dependsOn: ['ST-01'], status: 'todo' },
    ]);
    const text = readFileSync(t.path, 'utf-8');
    expect(text).toContain('| 1 | PRD-0001#FR-01: a user opts in per channel |');
    expect(text).toContain(
      '| ST-01 | Add the channel_opt_in table | none | todo | backend/migrations/ (new) |',
    );
    expect(lint('TASK-0001')).toEqual([]);
  });

  it('is refused until the HLD and everything derived from it is approved', async () => {
    const draftPrd = p.create({ kind: 'prd', type: 'general', name: 'Later', from: [hld] });
    await expect(create()).rejects.toThrow(
      /HLD-0001 is not ready for tickets:\n {2}- PRD-0002: draft, not approved/,
    );
    expect(await provider.list()).toEqual([]);
    p.approve(draftPrd);
    p.replace(draftPrd);
    expect((await create()).key).toBe('TASK-0001');
  });

  it('takes an amended source, and refuses a superseded or a deprecated one', async () => {
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(adr);
    p.correct(prd);
    p.correct(adr);
    expect((await create({ related_adrs: [adr] })).frontMatter.derived_from).toEqual([prd]);

    const middle = p.replace(prd);
    const last = p.replace(middle);
    await expect(create()).rejects.toThrow(
      `derived_from: ${prd} is superseded by ${last}; cite the one in force`,
    );
    const newAdr = p.replace(adr);
    await expect(create({ derived_from: [last], related_adrs: [adr] })).rejects.toThrow(
      `related_adrs: ${adr} is superseded by ${newAdr}; cite the one in force`,
    );
    p.deprecate(newAdr, 'No queue is left');
    await expect(create({ derived_from: [last], related_adrs: [newAdr] })).rejects.toThrow(
      `related_adrs: ${newAdr} is deprecated: No queue is left`,
    );
    await expect(create({ derived_from: [last], related_adrs: [adr] })).rejects.toThrow(
      `related_adrs: ${adr} is superseded by ${newAdr}`,
    );
  });

  it('refuses a source that waits for approval, and takes an ADR that does', async () => {
    const waiting = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [prd] });
    await expect(create({ related_adrs: [waiting] })).rejects.toThrow(/is not ready for tickets/);
    p.approve(waiting);
    const other = p.approvedHld('Billing');
    const draft = p.create({ kind: 'prd', type: 'general', name: 'Invoices', from: [other] });
    await expect(create({ derived_from: [draft] })).rejects.toThrow(
      /must be in force with no open question \(it is draft/,
    );
    const draftAdr = p.create({ kind: 'adr', type: 'lightweight', name: 'Ledger', from: [other] });
    expect((await create({ related_adrs: [draftAdr] })).key).toBe('TASK-0001');
  });

  it('is refused under an HLD that does not exist', async () => {
    await expect(create({}, 'HLD-0042')).rejects.toThrow(/HLD-0042 does not exist/);
  });

  it('refuses a draft that is not a complete ticket', async () => {
    await expect(create({ name: 'ab' })).rejects.toThrow(/name needs at least 3 characters/);
    await expect(create({ extra: true })).rejects.toThrow(/not in the shape of a ticket/);
    const sections = ticketDraft().sections as Record<string, unknown>;
    await expect(create({ sections: { ...sections, acceptanceCriteria: [] } })).rejects.toThrow(
      /TASK-0001 is not a valid ticket:\n {2}- Acceptance Criteria: /,
    );
    expect(existsSync(join(p.get(hld).hldFolder, 'tickets'))).toBe(false);
  });

  it('refuses links that do not resolve or are of the wrong kind', async () => {
    await expect(create({ derived_from: ['PRD-0042'] })).rejects.toThrow(/PRD-0042 does not exist/);
    await expect(create({ derived_from: [hld] })).rejects.toThrow(
      /HLD-0001 is not one of prd, fdd/,
    );
    await expect(create({ related_adrs: [prd] })).rejects.toThrow(/PRD-0001 is not one of adr/);
    await expect(create({ depends_on: ['TASK-0009'] })).rejects.toThrow(/TASK-0009 does not exist/);
  });

  it('numbers tickets across every HLD folder', async () => {
    await create();
    const other = p.approvedHld('Billing');
    const otherPrd = p.create({ kind: 'prd', type: 'general', name: 'Invoices', from: [other] });
    p.approve(otherPrd);
    const t = await create({ name: 'Invoice table', derived_from: [otherPrd] }, other);
    expect(t.key).toBe('TASK-0002');
    expect(t.hld).toBe(other);
    expect(await provider.nextId()).toBe('TASK-0003');
  });

  it('gives a sub task without an ID the next one, and starts each as todo', async () => {
    const sections = ticketDraft().sections as Record<string, unknown>;
    const t = await create({
      sections: {
        ...sections,
        subTasks: [
          { subTask: 'One', dependsOn: [] },
          { subTask: 'Two', dependsOn: ['ST-01', 'ST-01'], status: 'done' },
        ],
      },
    });
    expect(t.subTasks.map((s) => `${s.id} ${String(s.status)}`)).toEqual([
      'ST-01 todo',
      'ST-02 done',
    ]);
    expect(t.subTasks[1].dependsOn).toEqual(['ST-01']);
  });
});

describe('reading tickets', () => {
  it('lists open tickets, and Done only when asked', async () => {
    await create();
    await create({ name: 'Second ticket' });
    await provider.setStatus('TASK-0001', 'Done');
    expect((await provider.list()).map((t) => t.key)).toEqual(['TASK-0002']);
    expect((await provider.list({ includeDone: true })).map((t) => `${t.key} ${t.status}`)).toEqual(
      ['TASK-0001 Done', 'TASK-0002 Pending'],
    );
  });

  it('gets one by its key in any form, and null for one that is not there', async () => {
    await create();
    expect((await provider.get('task-1'))?.key).toBe('TASK-0001');
    expect(await provider.get('TASK-0009')).toBeNull();
  });

  it('has no iterations', async () => {
    await expect(provider.listIterations()).rejects.toThrow(/no iterations/);
    await expect(provider.list({ iteration: 'Sprint 1' })).rejects.toThrow(/no iterations/);
  });
});

describe('moving a ticket', () => {
  it('starts only when every ticket it depends on is Done', async () => {
    await create();
    await create({ name: 'Second ticket', depends_on: ['TASK-0001'] });
    await expect(provider.start('TASK-0002')).rejects.toThrow(
      /TASK-0002 cannot start: it depends on TASK-0001 \(Pending\)/,
    );
    await expect(provider.setStatus('TASK-0002', 'In progress')).rejects.toThrow(/cannot start/);
    expect((await provider.listReady()).ready.map((t) => t.key)).toEqual(['TASK-0001']);
    await provider.setStatus('TASK-0001', 'Done');
    expect((await provider.start('TASK-0002')).status).toBe('In progress');
    expect(readFileSync((await provider.get('TASK-0002'))!.path, 'utf-8')).toContain(
      'status: In progress',
    );
  });

  it('goes to review only when every sub task is done', async () => {
    await create();
    await provider.start('TASK-0001');
    await expect(provider.setStatus('TASK-0001', 'To review')).rejects.toThrow(
      /TASK-0001 cannot move to To review: ST-01 \(todo\), ST-02 \(todo\) — every sub task must be done$/,
    );
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    await provider.setSubTask('TASK-0001', 'st-2', 'in progress');
    await expect(provider.setStatus('TASK-0001', 'To review')).rejects.toThrow(
      /ST-02 \(in progress\)/,
    );
    await provider.setSubTask('TASK-0001', 'ST-02', 'done');
    expect((await provider.setStatus('TASK-0001', 'To review')).status).toBe('To review');
  });

  it('records the approver on Done, and drops it when the ticket leaves Done', async () => {
    await create();
    const approver = { approved_by: APPROVER, approved_at: '2026-12-27 14:30 (UTC-03:00)' };
    const done = await provider.setStatus('TASK-0001', 'Done', approver);
    expect(done.frontMatter).toMatchObject({ status: 'Done', ...approver });
    expect(readFileSync(done.path, 'utf-8')).toMatch(
      /\ncreated: .*\napproved_by: Grace Hopper <grace@example.com>\napproved_at: 2026-12-27 14:30 \(UTC-03:00\)\nopen_questions/,
    );
    expect(lint('TASK-0001').filter((f) => f.severity === 'error')).toEqual([]);

    const back = await provider.setStatus('TASK-0001', 'Pending');
    expect(back.frontMatter).not.toHaveProperty('approved_by');
    expect(back.frontMatter).not.toHaveProperty('approved_at');
  });
});

describe('sub tasks', () => {
  it('adds one with the next ID, as todo', async () => {
    await create();
    const t = await provider.addSubTask('TASK-0001', 'Validate the phone number');
    expect(t.subTasks[2]).toEqual({
      id: 'ST-03',
      subTask: 'Validate the phone number',
      dependsOn: [],
      status: 'todo',
    });
    expect(lint('TASK-0001')).toEqual([]);
  });

  it('refuses a status that is not one, and a sub task that is not there', async () => {
    await create();
    await expect(provider.setSubTask('TASK-0001', 'ST-01', 'blocked' as never)).rejects.toThrow(
      /"blocked" is not a sub task status: todo, in progress, done/,
    );
    await expect(provider.setSubTask('TASK-0001', 'ST-09', 'done')).rejects.toThrow(
      /TASK-0001 has no sub task ST-09/,
    );
  });

  it('adds one that depends on the sub tasks named, in any form, and refuses an unknown one', async () => {
    await create();
    const t = await provider.addSubTask('TASK-0001', 'Write the tests', ['st-1', 'ST-02', 'ST-1']);
    expect(t.subTasks[2].dependsOn).toEqual(['ST-01', 'ST-02']);
    expect(p.read('TASK-0001')).toContain('| ST-03 | Write the tests | ST-01, ST-02 | todo |  |');
    const before = p.read('TASK-0001');
    await expect(provider.addSubTask('TASK-0001', 'Ship it', ['ST-09'])).rejects.toThrow(
      /^ST-04 depends on ST-09, which is not a sub task of this ticket$/,
    );
    expect(p.read('TASK-0001')).toBe(before);
  });

  it('goes in progress only once every one it depends on is settled', async () => {
    await provider.create(
      draftWithSubTasks([
        { subTask: 'One', dependsOn: [] },
        { subTask: 'Two', dependsOn: [] },
        { subTask: 'Three', dependsOn: ['ST-01', 'ST-02'] },
      ]),
      { hld, author: AUTHOR },
    );
    await provider.setSubTask('TASK-0001', 'ST-02', 'in progress');
    const before = p.read('TASK-0001');
    await expect(provider.setSubTask('TASK-0001', 'ST-03', 'in progress')).rejects.toThrow(
      /^ST-03 cannot start: it depends on ST-01 \(todo\), ST-02 \(in progress\), and each must be done first$/,
    );
    expect(p.read('TASK-0001')).toBe(before);
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    await provider.setSubTask('TASK-0001', 'ST-02', 'done');
    await provider.setSubTask('TASK-0001', 'ST-03', 'in progress');
    // Moving one back leaves the ones that depend on it where they stand.
    const t = await provider.setSubTask('TASK-0001', 'ST-01', 'todo');
    expect(t.subTasks.map((s) => s.status)).toEqual(['todo', 'done', 'in progress']);
  });

  it('a "parallel:" prefix in the notes stays as text and changes nothing', async () => {
    const t = await provider.create(
      draftWithSubTasks([
        { subTask: 'One', dependsOn: [] },
        { subTask: 'Two', dependsOn: ['ST-01'], notes: 'parallel: with ST-01' },
      ]),
      { hld, author: AUTHOR },
    );
    expect(t.subTasks[1]).toMatchObject({ dependsOn: ['ST-01'], notes: 'parallel: with ST-01' });
    await expect(provider.setSubTask('TASK-0001', 'ST-02', 'in progress')).rejects.toThrow(
      /cannot start/,
    );
  });
});

describe('the sub tasks a draft must have', () => {
  const none = [[], undefined, { notApplicable: 'one step' }];

  it('refuses a ticket with none, when it is created and when its content is edited', async () => {
    for (const subTasks of none) {
      await expect(
        provider.create(draftWithSubTasks(subTasks), { hld, author: AUTHOR }),
      ).rejects.toThrow(/^a ticket needs at least one sub task$/);
    }
    expect(await provider.list()).toEqual([]);
    await create();
    const before = p.read('TASK-0001');
    for (const subTasks of none) {
      await expect(provider.amend('TASK-0001', draftWithSubTasks(subTasks))).rejects.toThrow(
        /^a ticket needs at least one sub task$/,
      );
    }
    expect(p.read('TASK-0001')).toBe(before);
  });

  const refused: Array<[string, unknown[], RegExp]> = [
    [
      'one that does not say what it depends on',
      [{ subTask: 'One', dependsOn: [] }, { subTask: 'Two' }],
      /^the draft is not in the shape of a ticket:\n {2}- sections\.subTasks\.1\.dependsOn: /,
    ],
    [
      'a dependency on one the ticket lacks',
      [{ subTask: 'One', dependsOn: ['ST-07'] }],
      /^ST-01 depends on ST-07, which is not a sub task of this ticket$/,
    ],
    [
      'one that depends on itself',
      [{ subTask: 'One', dependsOn: ['ST-01'] }],
      /^sub tasks depend on each other in a cycle: ST-01 → ST-01$/,
    ],
    [
      'a longer cycle',
      [
        { subTask: 'One', dependsOn: [] },
        { subTask: 'Two', dependsOn: ['ST-01', 'ST-03'] },
        { subTask: 'Three', dependsOn: ['ST-02'] },
      ],
      /^sub tasks depend on each other in a cycle: ST-02 → ST-03 → ST-02$/,
    ],
  ];
  it.each(refused)('refuses %s, on create and on amend', async (_name, subTasks, message) => {
    const draft = draftWithSubTasks(subTasks);
    await expect(provider.create(draft, { hld, author: AUTHOR })).rejects.toThrow(message);
    await create();
    const before = p.read('TASK-0001');
    await expect(provider.amend('TASK-0001', draft)).rejects.toThrow(message);
    expect(p.read('TASK-0001')).toBe(before);
  });

  it('never promotes one from a draft', async () => {
    const t = await provider.create(
      draftWithSubTasks([{ subTask: 'One', dependsOn: [], status: { promotedTo: 'TASK-0009' } }]),
      { hld, author: AUTHOR },
    );
    expect(t.subTasks[0].status).toBe('todo');
  });
});

describe('a ticket written before sub tasks had dependencies', () => {
  /** TASK-0001 with its table in the old shape. */
  async function old(): Promise<string> {
    await create();
    const text = inOldShape(p.read('TASK-0001'));
    expect(text).toContain('| ID | Sub task | Status | Notes |\n|---|---|---|---|\n| ST-01 |');
    p.write('TASK-0001', text);
    return text;
  }

  it('reads as sequential, in table order, and lints clean', async () => {
    await old();
    const t = (await provider.get('TASK-0001'))!;
    expect(t.subTasks.map((s) => s.dependsOn)).toEqual([[], ['ST-01']]);
    expect(lint('TASK-0001')).toEqual([]);
    await expect(provider.setSubTask('TASK-0001', 'ST-02', 'in progress')).rejects.toThrow(
      /^ST-02 cannot start: it depends on ST-01 \(todo\)/,
    );
  });

  it('keeps its table, byte for byte but for the status, through every move', async () => {
    const text = await old();
    await create({ name: 'Second ticket' });
    await provider.setStatus('TASK-0002', 'Done');
    await provider.start('TASK-0001');
    await provider.linkPr('TASK-0001', '42');
    await provider.addDependencies('TASK-0001', ['TASK-0002']);
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    await provider.setSubTask('TASK-0001', 'ST-02', 'done');
    await provider.setStatus('TASK-0001', 'To review');
    expect(p.read('TASK-0001')).toBe(
      text
        .replace('status: Pending', 'status: To review')
        .replace('depends_on: []\n', 'depends_on:\n  - TASK-0002\nazure:\n  pr: "42"\n')
        .replaceAll('| todo |', '| done |'),
    );
  });

  it('is written in the new shape when a sub task is added, with the same order', async () => {
    await old();
    const t = await provider.addSubTask('TASK-0001', 'Write the tests');
    expect(t.subTasks.map((s) => s.dependsOn)).toEqual([[], ['ST-01'], []]);
    expect(p.read('TASK-0001')).toContain(
      '| ID | Sub task | Depends on | Status | Notes |\n|---|---|---|---|---|\n' +
        '| ST-01 | Add the channel_opt_in table | none | todo | backend/migrations/ (new) |\n' +
        '| ST-02 | Build the opt-in screen | ST-01 | todo |  |\n' +
        '| ST-03 | Write the tests | none | todo |  |\n',
    );
  });

  it('is written in the new shape when its content is edited, each status kept', async () => {
    await old();
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    const t = await provider.amend('TASK-0001', ticketDraft());
    expect(t.subTasks.map((s) => [s.status, s.dependsOn])).toEqual([
      ['done', []],
      ['todo', ['ST-01']],
    ]);
    expect(p.read('TASK-0001')).toContain('| ID | Sub task | Depends on | Status | Notes |');
  });

  it.each([
    [
      'an empty table',
      '| ID | Sub task | Status | Notes |\n|---|---|---|---|\n| ST-01 |  |  |  |\n',
    ],
    ['N/A', '- N/A: one step\n'],
  ])(
    'with no sub task (%s) is still read, started, handed off and moved',
    async (_name, section) => {
      await create();
      const text = p
        .read('TASK-0001')
        .replace(/(## 4\. Sub Tasks\n\n)[\s\S]*?(?=\n## 5)/, `$1${section}`);
      p.write('TASK-0001', text);
      expect((await provider.get('TASK-0001'))!.subTasks).toEqual([]);
      expect(lint('TASK-0001')).toEqual([]);
      await provider.start('TASK-0001');
      await provider.linkPr('TASK-0001', '42');
      await provider.setStatus('TASK-0001', 'To review');
      await provider.setStatus('TASK-0001', 'Done');
      expect(p.read('TASK-0001')).toContain(`## 4. Sub Tasks\n\n${section}\n## 5.`);
    },
  );

  /** TASK-0001 in the old shape, its ST-02 promoted to TASK-0002, which stands in `status`. */
  async function promoted(status: 'Pending' | 'Done') {
    await old();
    await create({ name: 'Second ticket' });
    if (status === 'Done') await provider.setStatus('TASK-0002', status);
    p.write(
      'TASK-0001',
      p
        .read('TASK-0001')
        .replace('depends_on: []', 'depends_on:\n  - TASK-0002')
        .replace('opt-in screen | todo |', 'opt-in screen | promoted to TASK-0002 |'),
    );
  }

  it('with a promoted sub task is read, and that status is the one of its ticket', async () => {
    await promoted('Pending');
    expect(lint('TASK-0001')).toEqual([]);
    const t = (await provider.get('TASK-0001'))!;
    expect(t.subTasks[1].status).toEqual({ promotedTo: 'TASK-0002' });
    await expect(provider.setSubTask('TASK-0001', 'ST-02', 'done')).rejects.toThrow(
      /^ST-02 was promoted to TASK-0002; its status is that ticket's$/,
    );
    await expect(provider.start('TASK-0001')).rejects.toThrow(
      /it depends on TASK-0002 \(Pending\)/,
    );
  });

  it('counts a promoted sub task as settled, for the next one and for review', async () => {
    await promoted('Done');
    await provider.addSubTask('TASK-0001', 'Write the tests', ['ST-02']);
    await provider.start('TASK-0001');
    await provider.setSubTask('TASK-0001', 'ST-03', 'in progress');
    await provider.setSubTask('TASK-0001', 'ST-03', 'done');
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    expect((await provider.setStatus('TASK-0001', 'To review')).status).toBe('To review');
    const t = await provider.amend(
      'TASK-0001',
      draftWithSubTasks(
        [
          { id: 'ST-01', subTask: 'One', dependsOn: [] },
          { id: 'ST-02', subTask: 'Two', dependsOn: [] },
        ],
        { depends_on: ['TASK-0002'] },
      ),
    );
    expect(t.subTasks[1].status).toEqual({ promotedTo: 'TASK-0002' });
  });
});

describe('changing a ticket', () => {
  it('amends the content from a draft and keeps each sub task where it stood', async () => {
    await create();
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    const sections = ticketDraft().sections as Record<string, unknown>;
    const t = await provider.amend(
      'TASK-0001',
      ticketDraft({
        name: 'Channel opt-in, per user',
        sections: {
          ...sections,
          subTasks: [
            { id: 'ST-01', subTask: 'Add the table', dependsOn: [], status: 'todo' },
            { id: 'ST-02', subTask: 'Build the screen', dependsOn: [] },
            { subTask: 'Write the tests', dependsOn: ['ST-01', 'ST-02'] },
          ],
        },
      }),
    );
    expect(t.name).toBe('Channel opt-in, per user');
    expect(t.slug).toBe('channel-opt-in');
    expect(t.subTasks.map((s) => `${s.id} ${String(s.status)}`)).toEqual([
      'ST-01 done',
      'ST-02 todo',
      'ST-03 todo',
    ]);
    expect(t.frontMatter.id).toBe('TASK-0001');
  });

  it('keeps a source that left force when the ticket cited it, and warns', async () => {
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(adr);
    await create({ related_adrs: [adr] });
    expect(
      (await provider.amend('TASK-0001', ticketDraft({ related_adrs: [adr] }))).warnings,
    ).toEqual([]);
    const newPrd = p.replace(prd);
    p.deprecate(adr);
    const t = await provider.amend('TASK-0001', ticketDraft({ related_adrs: [adr] }));
    expect(t.warnings).toEqual([
      `TASK-0001 cites ${prd}, superseded by ${newPrd}`,
      `TASK-0001 cites ${adr}, which is deprecated`,
    ]);
    expect(t.frontMatter).toMatchObject({ derived_from: [prd], related_adrs: [adr] });
  });

  it('refuses to add a source that left force, one taken out before included', async () => {
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(adr);
    await create({ derived_from: [other] });
    const newPrd = p.replace(prd);
    p.deprecate(adr);
    const before = p.read('TASK-0001');
    await expect(provider.amend('TASK-0001', ticketDraft())).rejects.toThrow(
      `TASK-0001 cannot add ${prd}: it is superseded by ${newPrd}`,
    );
    await expect(
      provider.amend('TASK-0001', ticketDraft({ derived_from: [other], related_adrs: [adr] })),
    ).rejects.toThrow(`TASK-0001 cannot add ${adr}: it is deprecated`);
    expect(p.read('TASK-0001')).toBe(before);
  });

  it('adds dependencies, and refuses a cycle or a ticket that is not there', async () => {
    await create();
    await create({ name: 'Second ticket', depends_on: ['TASK-0001'] });
    await expect(provider.addDependencies('TASK-0001', ['TASK-0002'])).rejects.toThrow(
      /would form a cycle: TASK-0001 → TASK-0002 → TASK-0001/,
    );
    await expect(provider.addDependencies('TASK-0001', ['TASK-0001'])).rejects.toThrow(/itself/);
    await expect(provider.addDependencies('TASK-0001', ['TASK-0009'])).rejects.toThrow(/not found/);
    await create({ name: 'Third ticket' });
    expect(
      (await provider.addDependencies('TASK-0003', ['task-1', 'TASK-0001'])).dependsOn,
    ).toEqual(['TASK-0001']);
  });

  it('records a pull request in the azure block of the front matter', async () => {
    await create();
    const t = await provider.linkPr('TASK-0001', '42');
    expect(t.pr).toBe('42');
    expect(readFileSync(t.path, 'utf-8')).toContain('depends_on: []\nazure:\n  pr: "42"\n---\n');
    expect(lint('TASK-0001')).toEqual([]);
  });

  it('deletes the file', async () => {
    const t = await create();
    await provider.delete('TASK-0001');
    expect(existsSync(t.path)).toBe(false);
    await expect(provider.delete('TASK-0001')).rejects.toThrow(/not found/);
  });
});

describe('linting a ticket', () => {
  it('TKT-04: sub task IDs run in sequence', async () => {
    const t = await create();
    p.write('TASK-0001', readFileSync(t.path, 'utf-8').replace('| ST-02 |', '| ST-05 |'));
    expect(lint('TASK-0001').map((f) => f.rule)).toEqual(['TKT-04']);
  });

  it('TKT-06: a promoted sub task names a ticket that exists and is depended on', async () => {
    const t = await create();
    p.write(
      'TASK-0001',
      readFileSync(t.path, 'utf-8').replace(
        '| ST-02 | Build the opt-in screen | ST-01 | todo |',
        '| ST-02 | Build the opt-in screen | ST-01 | promoted to TASK-0042 |',
      ),
    );
    expect(
      lint('TASK-0001')
        .map((f) => f.rule)
        .sort(),
    ).toEqual(['TKT-06', 'TKT-06']);
  });

  it.each([
    ['ST-09', 'Sub Tasks: ST-02 depends on ST-09, which is not a sub task of this ticket'],
    ['ST-02', 'Sub Tasks: sub tasks depend on each other in a cycle: ST-02 → ST-02'],
    ['', 'Sub Tasks › row 2 › dependsOn › row 1: must look like ST-01'],
  ])('TKT-09: a sub task cannot depend on "%s"', async (dep, message) => {
    await create();
    p.write('TASK-0001', p.read('TASK-0001').replace('| ST-01 | todo |', `| ${dep} | todo |`));
    expect(lint('TASK-0001')).toEqual([
      expect.objectContaining({ rule: 'TKT-09', severity: 'error', message }),
    ]);
  });

  it('TKT-07: a PRD above it that left force is a warning', async () => {
    await create();
    p.deprecate(prd);
    expect(lint('TASK-0001').map((f) => `${f.rule}:${f.severity}`)).toEqual(['TKT-07:warning']);
  });
});
