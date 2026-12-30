import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AzureTicketProvider,
  columnForStatus,
  listWiql,
  moveFields,
  statesWiql,
  statusFromColumn,
  subTaskStatusFromState,
  subTaskTitle,
  updateFieldsArgs,
} from '../src/providers/azure.js';
import { loadIndex, mustGet } from '../src/spec/artifacts.js';
import { lintArtifact } from '../src/spec/lint.js';
import { AUTHOR, specProject } from './helpers/spec-project.js';
import { ticketDraft } from './helpers/ticket-draft.js';

/** A stand-in for Boards: the work items `az` would hold, and every call made to it. */
const boards = vi.hoisted(() => ({
  items: new Map<number, Record<string, string>>(),
  next: 1196,
  reads: [] as string[][],
  mutations: [] as Array<{ args: string[]; ran: boolean }>,
  relations: [] as Array<{ id: number; type: string; target: number }>,
}));

vi.mock('../src/exec.js', async (importOriginal) => {
  // git itself still runs: the approval store and the approver come from the repository.
  const real = await importOriginal<typeof import('../src/exec.js')>();
  const flag = (args: string[], name: string) => args[args.indexOf(name) + 1];
  const fieldsOf = (args: string[]) => {
    const at = args.indexOf('--fields');
    const out: Record<string, string> = {};
    if (at === -1) return out;
    for (const pair of args.slice(at + 1)) {
      if (pair.startsWith('--')) break;
      const eq = pair.indexOf('=');
      out[pair.slice(0, eq)] = pair.slice(eq + 1);
    }
    return out;
  };
  return {
    execRead: (args: string[]) => {
      if (args[0] === 'git') return real.execRead(args);
      boards.reads.push(args);
      if (args.includes('signed-in-user')) return JSON.stringify({ mail: 'ada@example.com' });
      if (args.includes('show')) {
        const id = Number(flag(args, '--id'));
        const rel: Record<string, string> = {
          parent: 'System.LinkTypes.Hierarchy-Reverse',
          predecessor: 'System.LinkTypes.Dependency-Reverse',
        };
        const relations = boards.relations
          .filter((r) => r.id === id)
          .map((r) => ({
            rel: rel[r.type],
            url: `https://dev.azure.com/acme/_apis/wit/workItems/${r.target}`,
          }));
        return JSON.stringify({
          id,
          fields: boards.items.get(id) ?? {},
          ...(args.includes('--expand') ? { relations } : {}),
        });
      }
      if (args.includes('query')) {
        const wiql = flag(args, '--wiql');
        const ids = (/IN \(([^)]*)\)/.exec(wiql)?.[1] ?? '')
          .split(',')
          .map((n) => Number(n.trim()));
        const notDone = /\[System\.State\] <> '([^']*)'/.exec(wiql)?.[1];
        const rows = ids
          .filter((id) => boards.items.has(id))
          .filter((id) => boards.items.get(id)!['System.State'] !== notDone)
          .map((id) => ({ id, fields: boards.items.get(id) }));
        return rows.length ? JSON.stringify(rows) : '';
      }
      throw new Error(`unexpected read: ${args.join(' ')}`);
    },
    execMutate: (args: string[], dryRun: boolean) => {
      boards.mutations.push({ args, ran: !dryRun });
      if (dryRun) return { command: args.join(' '), ran: false, stdout: '', stderr: '', code: 0 };
      let stdout = '{}';
      if (args.includes('relation')) {
        const link = {
          id: Number(flag(args, '--id')),
          type: flag(args, '--relation-type'),
          target: Number(flag(args, '--target-id')),
        };
        if (args.includes('remove')) {
          boards.relations = boards.relations.filter(
            (r) => !(r.id === link.id && r.type === link.type && r.target === link.target),
          );
        } else boards.relations.push(link);
      } else if (args.includes('create')) {
        const id = boards.next++;
        boards.items.set(id, {
          'System.Title': flag(args, '--title'),
          'System.WorkItemType': flag(args, '--type'),
          'System.Description': flag(args, '--description'),
          'WEF_ABC_Kanban.Column': '',
          ...fieldsOf(args),
        });
        stdout = JSON.stringify({ id });
      } else if (args.includes('update')) {
        const id = Number(flag(args, '--id'));
        Object.assign(boards.items.get(id) ?? {}, fieldsOf(args));
      } else if (args.includes('delete')) {
        boards.items.delete(Number(flag(args, '--id')));
      }
      return { command: args.join(' '), ran: true, stdout, stderr: '', code: 0 };
    },
  };
});

let p: ReturnType<typeof specProject>;
let hld: string;

beforeEach(() => {
  boards.items.clear();
  boards.next = 1196;
  boards.reads.length = 0;
  boards.mutations.length = 0;
  boards.relations = [];
  p = specProject('azure');
  hld = p.approvedHld();
  p.approve(p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] }));
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

const COLUMNS = { todo: 'To Do', inProgress: 'Doing', toReview: 'To Review', done: 'Done' };
const azure = (dryRun = false) =>
  new AzureTicketProvider({
    organization: 'https://dev.azure.com/acme',
    project: 'Shop',
    cwd: p.dir,
    dryRun,
    columns: COLUMNS,
    columnStates: { 'To Do': 'To Do', Doing: 'Doing', 'To Review': 'Doing', Done: 'Done' },
  });
const create = (over: Record<string, unknown> = {}, provider = azure()) =>
  provider.create(ticketDraft(over), { hld, author: AUTHOR });
const ran = () => boards.mutations.filter((m) => m.ran).map((m) => m.args);
const kindOf = (args: string[]) =>
  args.includes('relation')
    ? 'relation'
    : `${args[3]}${args.includes('--type') ? ` ${args[args.indexOf('--type') + 1]}` : ''}`;

describe('creating a ticket with Azure DevOps', () => {
  it('previews without --yes: nothing on Boards, no file', async () => {
    const t = await create({}, azure(true));
    expect(t.key).toBe('TASK-0001');
    expect(boards.mutations.every((m) => !m.ran)).toBe(true);
    expect(boards.mutations.map((m) => kindOf(m.args))).toEqual([
      'create Issue',
      'create Task',
      'relation',
      'create Task',
      'relation',
    ]);
    expect(boards.items.size).toBe(0);
    expect(existsSync(join(p.get(hld).hldFolder, 'tickets'))).toBe(false);
  });

  it('writes the file with no status and an issue on Boards that mirrors it', async () => {
    const t = await create();
    expect(t).toMatchObject({ key: 'TASK-0001', status: 'Pending', workItem: 1196 });
    expect(Object.keys(t.frontMatter)).not.toContain('status');
    expect(t.frontMatter.azure).toEqual({ work_item: 1196 });

    const text = readFileSync(t.path, 'utf-8');
    expect(text).not.toMatch(/^status:/m);
    expect(text).toContain('depends_on: []\nazure:\n  work_item: 1196\n---\n');
    expect(text).toContain('| ID | Sub task | Work item | Notes |');
    expect(text).toContain(
      '| ST-01 | Add the channel_opt_in table | 1197 | backend/migrations/ (new) |',
    );
    expect(text).toContain('| ST-02 | Build the opt-in screen | 1198 |  |');

    const issue = boards.items.get(1196)!;
    expect(issue['System.WorkItemType']).toBe('Issue');
    expect(issue['System.Title']).toBe('Channel opt-in');
    expect(issue['System.State']).toBe('To Do');
    expect(issue['System.Description']).toContain('<h2>3. Acceptance Criteria</h2>');
    expect(issue['System.Description']).toContain(
      '<td>ST-02</td><td>Build the opt-in screen</td><td>1198</td>',
    );
    expect(issue['System.Description']).not.toContain('kodi:ticket:');

    const index = loadIndex(p.root);
    expect(lintArtifact(index, mustGet(index, 'TASK-0001'))).toEqual([]);
  });

  it('makes each sub task a child Task of the issue', async () => {
    await create();
    expect(boards.items.get(1197)).toMatchObject({
      'System.WorkItemType': 'Task',
      'System.Title': 'ST-01 — Add the channel_opt_in table',
      'System.State': 'To Do',
    });
    const relations = ran().filter((a) => a.includes('relation'));
    expect(
      relations.map((a) => [a[a.indexOf('--id') + 1], a[a.indexOf('--target-id') + 1]]),
    ).toEqual([
      ['1197', '1196'],
      ['1198', '1196'],
    ]);
    expect(relations.every((a) => a[a.indexOf('--relation-type') + 1] === 'parent')).toBe(true);
  });

  it('checks the draft before anything is created on Boards', async () => {
    const sections = ticketDraft().sections as Record<string, unknown>;
    await expect(create({ sections: { ...sections, acceptanceCriteria: [] } })).rejects.toThrow(
      /not a valid ticket/,
    );
    expect(boards.mutations).toEqual([]);
  });
});

describe('status with Azure DevOps lives on Boards', () => {
  it('lists each ticket where its issue stands, and leaves out one Boards does not return', async () => {
    await create();
    await create({ name: 'Second ticket' });
    boards.items.get(1196)!['System.BoardColumn'] = 'To Review';
    boards.items.get(1196)!['System.State'] = 'Doing';
    boards.items.get(1199)!['System.State'] = 'Done';
    expect((await azure().list()).map((t) => `${t.key} ${t.status}`)).toEqual([
      'TASK-0001 To review',
    ]);
    expect((await azure().list({ includeDone: true })).map((t) => `${t.key} ${t.status}`)).toEqual([
      'TASK-0001 To review',
      'TASK-0002 Done',
    ]);
  });

  it('starts a ticket: state, Kanban column and assignee in one update', async () => {
    await create();
    const t = await azure().start('TASK-0001');
    expect(t.status).toBe('In progress');
    const update = ran().at(-1)!;
    expect(update.slice(0, 6)).toEqual(['az', 'boards', 'work-item', 'update', '--id', '1196']);
    expect(update.slice(update.indexOf('--fields') + 1, update.indexOf('--organization'))).toEqual([
      'System.State=Doing',
      'WEF_ABC_Kanban.Column=Doing',
      'System.AssignedTo=ada@example.com',
    ]);
    expect(readFileSync(t.path, 'utf-8')).not.toMatch(/^status:/m);
  });

  it('refuses to start while a ticket it depends on is not Done on Boards', async () => {
    await create();
    await create({ name: 'Second ticket', depends_on: ['TASK-0001'] });
    await expect(azure().start('TASK-0002')).rejects.toThrow(
      /TASK-0002 cannot start: it depends on TASK-0001 \(Pending\)/,
    );
    boards.items.get(1196)!['System.State'] = 'Done';
    expect((await azure().start('TASK-0002')).status).toBe('In progress');
  });

  it('reads each sub task from its child Task, and holds review until all are Done', async () => {
    await create();
    await azure().setSubTask('TASK-0001', 'ST-01', 'done');
    await azure().setSubTask('TASK-0001', 'ST-02', 'in progress');
    expect(boards.items.get(1197)!['System.State']).toBe('Done');
    expect(boards.items.get(1198)!['System.State']).toBe('Doing');
    expect((await azure().get('TASK-0001'))!.subTasks.map((s) => s.status)).toEqual([
      'done',
      'in progress',
    ]);
    await expect(azure().setStatus('TASK-0001', 'To review')).rejects.toThrow(
      /ST-02 \(in progress\)/,
    );
    boards.items.get(1198)!['System.State'] = 'Done';
    await azure().setStatus('TASK-0001', 'To review');
    expect(boards.items.get(1196)).toMatchObject({
      'System.State': 'Doing',
      'WEF_ABC_Kanban.Column': 'To Review',
    });
  });

  it('moves to Done on Boards and records no approver in the file', async () => {
    await create();
    const before = readFileSync(p.get('TASK-0001').path, 'utf-8');
    await azure().setStatus('TASK-0001', 'Done', {
      approved_by: 'Grace Hopper <grace@example.com>',
      approved_at: '2026-12-27 14:30 (UTC-03:00)',
    });
    expect(boards.items.get(1196)).toMatchObject({ 'System.State': 'Done' });
    const after = readFileSync(p.get('TASK-0001').path, 'utf-8');
    expect(after).toBe(before);
    expect(after).not.toMatch(/approved_by|approved_at/);
  });

  it('refuses an approver in the front matter of a ticket file', async () => {
    await create();
    p.write(
      'TASK-0001',
      p
        .read('TASK-0001')
        .replace(/(created: .*\n)/, '$1approved_by: Grace Hopper <g@example.com>\n'),
    );
    const rules = lintArtifact(p.index(), p.get('TASK-0001')).map((f) => f.rule);
    expect(rules).toContain('FM-02');
  });

  it('previews a move without --yes', async () => {
    await create();
    boards.mutations.length = 0;
    await azure(true).setStatus('TASK-0001', 'In progress');
    expect(boards.mutations.map((m) => m.ran)).toEqual([false]);
    expect(boards.items.get(1196)!['System.State']).toBe('To Do');
  });
});

describe('content with Azure DevOps: the file wins', () => {
  it('amend rewrites the file and pushes title and description over the issue', async () => {
    await create();
    boards.items.get(1196)!['System.Description'] = '<p>edited by hand on Boards</p>';
    const t = await azure().amend('TASK-0001', ticketDraft({ name: 'Channel opt-in, per user' }));
    expect(t.name).toBe('Channel opt-in, per user');
    expect(t.workItem).toBe(1196);
    expect(t.subTasks.map((s) => s.workItem)).toEqual([1197, 1198]);
    expect(boards.items.get(1196)).toMatchObject({ 'System.Title': 'Channel opt-in, per user' });
    expect(boards.items.get(1196)!['System.Description']).toContain(
      '<h1>Channel opt-in, per user</h1>',
    );
    expect(boards.items.get(1196)!['System.Description']).not.toContain('edited by hand');
  });

  it('adds a sub task as a new child Task', async () => {
    await create();
    const t = await azure().addSubTask('TASK-0001', 'Validate the phone number');
    expect(t.subTasks[2]).toMatchObject({ id: 'ST-03', workItem: 1199, status: 'todo' });
    expect(boards.items.get(1199)!['System.Title']).toBe('ST-03 — Validate the phone number');
    expect(readFileSync(t.path, 'utf-8')).toContain(
      '| ST-03 | Validate the phone number | 1199 |  |',
    );
  });

  it('drops the child Task of a sub task the amended draft no longer has', async () => {
    await create();
    const sections = ticketDraft().sections as Record<string, unknown>;
    await azure().amend(
      'TASK-0001',
      ticketDraft({
        sections: { ...sections, subTasks: [{ id: 'ST-01', subTask: 'Add the table' }] },
      }),
    );
    expect(boards.items.has(1198)).toBe(false);
    expect(boards.items.get(1197)!['System.Title']).toBe('ST-01 — Add the table');
  });

  it('promotes a sub task: a new issue, the child Task gone, the row naming the new ticket', async () => {
    await create();
    const made = await azure().promoteSubTask('TASK-0001', 'ST-02', AUTHOR);
    expect(made).toMatchObject({
      key: 'TASK-0002',
      workItem: 1199,
      name: 'Build the opt-in screen',
    });
    expect(boards.items.has(1198)).toBe(false);
    const original = (await azure().get('TASK-0001'))!;
    expect(original.dependsOn).toEqual(['TASK-0002']);
    expect(original.subTasks[1].status).toEqual({ promotedTo: 'TASK-0002' });
    expect(readFileSync(original.path, 'utf-8')).toContain(
      '| ST-02 | Build the opt-in screen | promoted to TASK-0002 |  |',
    );
  });

  it('records a pull request beside the work item', async () => {
    await create();
    const t = await azure().linkPr('1196', '42');
    expect(t.key).toBe('TASK-0001');
    expect(readFileSync(t.path, 'utf-8')).toContain('azure:\n  work_item: 1196\n  pr: "42"\n---\n');
  });

  it('deletes the issue, its child Tasks and the file', async () => {
    const t = await create();
    await azure().delete('TASK-0001');
    expect(boards.items.size).toBe(0);
    expect(existsSync(t.path)).toBe(false);
  });
});

describe('dependencies and iterations on Boards', () => {
  const predecessors = (id: number) =>
    boards.relations.filter((r) => r.id === id && r.type === 'predecessor').map((r) => r.target);

  it('links a new ticket to the issue of each ticket it depends on, as its Predecessor', async () => {
    await create();
    await create({ name: 'Second ticket', depends_on: ['TASK-0001'] });
    expect(predecessors(1199)).toEqual([1196]);
    expect(predecessors(1196)).toEqual([]);
    // sub tasks stay children of their own issue
    expect(boards.relations.filter((r) => r.type === 'parent' && r.target === 1199)).toHaveLength(
      2,
    );
  });

  it('adds the link when a dependency is declared later, once', async () => {
    await create();
    await create({ name: 'Second ticket' });
    await azure().addDependencies('TASK-0002', ['TASK-0001']);
    await azure().addDependencies('TASK-0002', ['TASK-0001']);
    expect(predecessors(1199)).toEqual([1196]);
  });

  it('drops the link when the amended draft drops the dependency', async () => {
    await create();
    await create({ name: 'Second ticket', depends_on: ['TASK-0001'] });
    await azure().amend('TASK-0002', ticketDraft({ name: 'Second ticket', depends_on: [] }));
    expect(predecessors(1199)).toEqual([]);
  });

  it('links the original ticket to the one a sub task was promoted to', async () => {
    await create();
    const made = await azure().promoteSubTask('TASK-0001', 'ST-02', AUTHOR);
    expect(predecessors(1196)).toEqual([made.workItem]);
  });

  it('does not ask Boards for links of a ticket that has no dependency', async () => {
    await create();
    boards.reads.length = 0;
    await azure().amend('TASK-0001', ticketDraft({ name: 'Renamed ticket' }));
    expect(boards.reads.some((r) => r.includes('--expand'))).toBe(false);
  });

  it('puts a sub task added later in the iteration its issue is scheduled in', async () => {
    await create();
    boards.items.get(1196)!['System.IterationPath'] = 'Shop\\Sprint 3';
    await azure().addSubTask('TASK-0001', 'Validate the phone number');
    expect(boards.items.get(1199)!['System.IterationPath']).toBe('Shop\\Sprint 3');
  });
});

describe('azure helpers', () => {
  it('queries only the issues the ticket files name, in the project, not Done', () => {
    const wiql = listWiql('Shop', 'Done', undefined, [1196, 1199]);
    expect(wiql).toContain("[System.WorkItemType] = 'Issue'");
    expect(wiql).toContain("[System.TeamProject] = 'Shop'");
    expect(wiql).toContain('[System.Id] IN (1196, 1199)');
    expect(wiql).toContain("[System.State] <> 'Done'");
    expect(wiql).not.toContain('System.Description');
    expect(listWiql("O'Brien")).toContain("'O''Brien'");
    expect(statesWiql([7, 8])).toContain('[System.Id] IN (7, 8)');
  });

  it('filters by iteration, with the unscheduled ones when asked', () => {
    expect(listWiql('Shop', undefined, { path: 'Shop\\Sprint 3' })).toContain(
      "AND [System.IterationPath] UNDER 'Shop\\Sprint 3'",
    );
    expect(
      listWiql('Shop', undefined, { path: 'Shop\\Sprint 3', unscheduledName: 'Shop' }),
    ).toContain(
      "([System.IterationPath] UNDER 'Shop\\Sprint 3' OR [System.IterationPath] = 'Shop')",
    );
  });

  it('maps a status to its column and back', () => {
    expect(columnForStatus('To review', COLUMNS)).toBe('To Review');
    expect(columnForStatus('Pending', COLUMNS)).toBe('To Do');
    expect(statusFromColumn('Doing', COLUMNS)).toBe('In progress');
    expect(statusFromColumn('Elsewhere', COLUMNS)).toBeUndefined();
  });

  it('moves by state and, when the card is placed, by its Kanban column', () => {
    expect(
      moveFields('To review', COLUMNS, { 'To Review': 'Doing' }, 'WEF_X_Kanban.Column'),
    ).toEqual(['System.State=Doing', 'WEF_X_Kanban.Column=To Review']);
    expect(moveFields('Done', COLUMNS, undefined)).toEqual(['System.State=Done']);
  });

  it('puts every field of an update on one --fields flag', () => {
    expect(updateFieldsArgs('7', ['A=1', 'B=2'])).toEqual([
      'az',
      'boards',
      'work-item',
      'update',
      '--id',
      '7',
      '--fields',
      'A=1',
      'B=2',
    ]);
  });

  it('names a child Task after its sub task, and reads its state as a status', () => {
    expect(subTaskTitle({ id: 'ST-01', subTask: 'Add the table' })).toBe('ST-01 — Add the table');
    expect(subTaskStatusFromState('Doing')).toBe('in progress');
    expect(subTaskStatusFromState('Done')).toBe('done');
    expect(subTaskStatusFromState('Removed')).toBe('todo');
  });
});
