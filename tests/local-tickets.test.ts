import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalTicketProvider } from '../src/providers/local.js';
import { loadIndex, mustGet } from '../src/spec/artifacts.js';
import { lintArtifact } from '../src/spec/lint.js';
import { APPROVER, AUTHOR, specProject } from './helpers/spec-project.js';
import { ticketDraft } from './helpers/ticket-draft.js';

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
        status: 'todo',
        notes: 'backend/migrations/ (new)',
      },
      { id: 'ST-02', subTask: 'Build the opt-in screen', status: 'todo' },
    ]);
    const text = readFileSync(t.path, 'utf-8');
    expect(text).toContain('| 1 | PRD-0001#FR-01: a user opts in per channel |');
    expect(text).toContain(
      '| ST-01 | Add the channel_opt_in table | todo | backend/migrations/ (new) |',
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
      sections: { ...sections, subTasks: [{ subTask: 'One' }, { subTask: 'Two', status: 'done' }] },
    });
    expect(t.subTasks.map((s) => `${s.id} ${String(s.status)}`)).toEqual([
      'ST-01 todo',
      'ST-02 done',
    ]);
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

  it('goes to review only when every sub task is done or promoted', async () => {
    await create();
    await provider.start('TASK-0001');
    await expect(provider.setStatus('TASK-0001', 'To review')).rejects.toThrow(
      /TASK-0001 cannot move to To review: ST-01 \(todo\), ST-02 \(todo\)/,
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

  it('promotes one to a ticket the original then depends on', async () => {
    await create();
    await provider.start('TASK-0001');
    const made = await provider.promoteSubTask('TASK-0001', 'ST-02', AUTHOR);
    expect(made).toMatchObject({
      key: 'TASK-0002',
      name: 'Build the opt-in screen',
      status: 'Pending',
      hld: 'HLD-0001',
      dependsOn: [],
    });
    expect(made.frontMatter.derived_from).toEqual(['PRD-0001']);
    expect(made.sections.acceptanceCriteria).toEqual(
      (ticketDraft().sections as Record<string, unknown>).acceptanceCriteria,
    );

    const original = (await provider.get('TASK-0001'))!;
    expect(original.dependsOn).toEqual(['TASK-0002']);
    expect(original.subTasks[1].status).toEqual({ promotedTo: 'TASK-0002' });
    expect(readFileSync(original.path, 'utf-8')).toContain(
      '| ST-02 | Build the opt-in screen | promoted to TASK-0002 |  |',
    );
    expect(lint('TASK-0001')).toEqual([]);
    expect(lint('TASK-0002')).toEqual([]);

    await expect(provider.promoteSubTask('TASK-0001', 'ST-02', AUTHOR)).rejects.toThrow(
      /already promoted to TASK-0002/,
    );
    await expect(provider.setSubTask('TASK-0001', 'ST-02', 'done')).rejects.toThrow(
      /promoted to TASK-0002/,
    );
  });

  it('holds the original ticket until the promoted one is Done, and counts it as settled', async () => {
    await create();
    await provider.promoteSubTask('TASK-0001', 'ST-02', AUTHOR);
    await expect(provider.start('TASK-0001')).rejects.toThrow(
      /it depends on TASK-0002 \(Pending\)/,
    );
    await provider.setStatus('TASK-0002', 'Done');
    await provider.start('TASK-0001');
    await provider.setSubTask('TASK-0001', 'ST-01', 'done');
    expect((await provider.setStatus('TASK-0001', 'To review')).status).toBe('To review');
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
            { id: 'ST-01', subTask: 'Add the table', status: 'todo' },
            { id: 'ST-02', subTask: 'Build the screen' },
            { subTask: 'Write the tests' },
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
        '| ST-02 | Build the opt-in screen | todo |',
        '| ST-02 | Build the opt-in screen | promoted to TASK-0042 |',
      ),
    );
    expect(
      lint('TASK-0001')
        .map((f) => f.rule)
        .sort(),
    ).toEqual(['TKT-06', 'TKT-06']);
  });

  it('TKT-07: a PRD above it that left force is a warning', async () => {
    await create();
    p.deprecate(prd);
    expect(lint('TASK-0001').map((f) => `${f.rule}:${f.severity}`)).toEqual(['TKT-07:warning']);
  });
});
