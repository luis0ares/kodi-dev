import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Command } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTicketsCommand, writeAndSchedule } from '../src/commands/tickets.js';
import { SubTasksNotLinked } from '../src/providers/base.js';
import { LocalTicketProvider } from '../src/providers/local.js';
import { loadIndex, mustGet } from '../src/spec/artifacts.js';
import { createDocument, deprecate, Refused, setStatus } from '../src/spec/lifecycle.js';
import { fixArtifact } from '../src/spec/lint.js';
import { defOf } from '../src/spec/artifacts.js';
import { hldRoot } from '../src/spec/store.js';
import { addEntry } from '../src/task-memory.js';
import { renderArtifact, type ArtifactDocument } from '../src/templates/render.js';
import { gitRepo } from './helpers/git-repo.js';
import { sample } from './helpers/sample.js';
import { grantApproval, hasApproval } from './helpers/approval-project.js';
import { AUTHOR } from './helpers/spec-project.js';
import { draftWithSubTasks, ticketDraft } from './helpers/ticket-draft.js';

describe('kodi tickets, from the command line', () => {
  let dir: string;
  let cwd: string;
  let stdout: string;
  let stderr: string;
  let draft: string;

  async function tickets(...args: string[]) {
    stdout = '';
    stderr = '';
    process.exitCode = 0;
    const program = new Command().exitOverride();
    registerTicketsCommand(program);
    await program.parseAsync(['node', 'kodi', 'tickets', ...args]);
    const code = process.exitCode;
    process.exitCode = 0;
    return { stdout, stderr, code };
  }
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', dir, ...args], { encoding: 'utf-8' }).trim();

  /** An approved document of `kind`, filled from the sample of its type. */
  function approved(input: Parameters<typeof createDocument>[1]): string {
    const root = hldRoot(dir);
    const id = createDocument(loadIndex(root), input).id;
    const a = mustGet(loadIndex(root), id);
    const def = defOf(a, 'local')!;
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const sections =
      a.kind === 'hld'
        ? {
            ...doc.sections,
            derivedArtifacts: [{ artifact: 'prd', type: 'general', name: 'Opt-in' }],
          }
        : doc.sections;
    writeFileSync(
      a.path,
      renderArtifact({ ...doc, frontMatter: a.frontMatter, sections }, def, def.frontMatterFields),
    );
    fixArtifact(loadIndex(root), mustGet(loadIndex(root), id));
    if (a.kind !== 'hld') setStatus(loadIndex(root), mustGet(loadIndex(root), id), 'review');
    grantApproval(dir, id, 'approve');
    setStatus(loadIndex(root), mustGet(loadIndex(root), id), 'approved');
    return id;
  }

  beforeEach(() => {
    cwd = process.cwd();
    dir = gitRepo('# Project\n');
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
    const hld = approved({ kind: 'hld', type: 'feature', name: 'Notifications', author: AUTHOR });
    approved({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld], author: AUTHOR });
    draft = join(dir, 'draft.json');
    writeFileSync(draft, JSON.stringify(ticketDraft()));
    process.chdir(dir);
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      stdout += String(chunk);
      return true;
    });
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
      stderr += String(chunk);
      return true;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });

  it('create takes only a draft and an HLD', async () => {
    const made = await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    expect(made.stdout).toBe(
      `Created TASK-0001 (Pending) — Channel opt-in\n` +
        `${join('docs', 'hld', '0001-notifications', 'tickets', 'task-0001-channel-opt-in.md')}\n`,
    );
    await expect(tickets('create', '-f', draft)).rejects.toThrow(/--hld/);
    await expect(tickets('create', '--hld', 'HLD-0001', '-t', 'Title')).rejects.toThrow();
    const missing = await tickets('create', '-f', join(dir, 'nope.json'), '--hld', 'HLD-0001');
    expect(missing.code).toBe(1);
    expect(missing.stderr).toContain('cannot read the draft');
  });

  it('amend warns on stderr of a source that left force, and prints the ticket as before', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    grantApproval(dir, 'PRD-0001', 'deprecate', new Date(), 'Dropped');
    const index = loadIndex(hldRoot(dir));
    deprecate(index, mustGet(index, 'PRD-0001'), 'Dropped');
    const amended = await tickets('amend', 'TASK-0001', '-f', draft, '--yes');
    expect(amended).toEqual({
      stdout: 'Amended TASK-0001\n',
      stderr: 'warning: TASK-0001 cites PRD-0001, which is deprecated\n',
      code: 0,
    });
    const json = await tickets('amend', 'TASK-0001', '-f', draft, '--yes', '--json');
    expect(JSON.parse(json.stdout)).not.toHaveProperty('warnings');

    // A board that cannot link the sub tasks hides no warning.
    const board = LocalTicketProvider.prototype as unknown as {
      linkSubTasks: () => Promise<string[]>;
    };
    vi.spyOn(board, 'linkSubTasks').mockResolvedValue(['ST-02 → ST-01 could not be linked: no']);
    expect(await tickets('amend', 'TASK-0001', '-f', draft, '--yes')).toEqual({
      stdout: '',
      stderr:
        'warning: TASK-0001 cites PRD-0001, which is deprecated\n' +
        'TASK-0001 was written, but ST-02 → ST-01 could not be linked: no\n',
      code: 1,
    });
  });

  it('start cuts slice/<key> in lower case, and no branch for a ticket that cannot start', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    writeFileSync(
      draft,
      JSON.stringify(ticketDraft({ name: 'Second', depends_on: ['TASK-0001'] })),
    );
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');

    const blocked = await tickets('start', 'TASK-0002', '--yes');
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toContain('TASK-0002 cannot start: it depends on TASK-0001 (Pending)');
    expect(git('branch', '--list', 'slice/*')).toBe('');

    const started = await tickets('start', 'task-1', '--yes');
    expect(started.stdout).toContain('TASK-0001 → In progress\nbranch: slice/task-0001');
    expect(git('rev-parse', '--abbrev-ref', 'HEAD')).toBe('slice/task-0001');
  });

  it('start --worktree puts it under .claude/worktrees/slice-<key>', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    const started = await tickets('start', 'TASK-0001', '--worktree', '--yes');
    expect(started.stdout).toContain(
      `worktree: ${join(dir, '.claude', 'worktrees', 'slice-task-0001')}`,
    );
  });

  it('drives sub tasks, hand-off and Done', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    await tickets('start', 'TASK-0001', '--yes');
    const early = await tickets('hand-off', 'TASK-0001', '--yes');
    expect(early.code).toBe(1);
    expect(early.stderr).toContain('— every sub task must be done\n');

    expect((await tickets('subtask', 'add', 'TASK-0001', 'Write the tests', '--yes')).stdout).toBe(
      'TASK-0001 ST-03 (todo) — Write the tests\n',
    );
    expect((await tickets('subtask', 'set', 'TASK-0001', 'ST-01', 'done', '--yes')).stdout).toBe(
      'TASK-0001 ST-01 → done\n',
    );
    await tickets('subtask', 'set', 'TASK-0001', 'ST-02', 'in progress', '--yes');
    await tickets('subtask', 'set', 'TASK-0001', 'ST-02', 'done', '--yes');
    await tickets('subtask', 'set', 'TASK-0001', 'ST-03', 'done', '--yes');

    expect((await tickets('hand-off', 'TASK-0001', '--pr', '42', '--yes')).stdout).toBe(
      'TASK-0001 → To review (PR 42)\n',
    );
    const shown = (await tickets('get', 'TASK-0001')).stdout;
    expect(shown).toContain('TASK-0001  (To review)  Channel opt-in');
    expect(shown).toContain('pr: 42');
    expect(shown).toContain('ST-03  done          Write the tests');

    grantApproval(dir, 'TASK-0001', 'done');
    expect((await tickets('set-status', 'TASK-0001', 'Done', '--yes')).stdout).toBe(
      'TASK-0001 → Done\n',
    );
  });

  it('subtask list-ready prints the ready ones, then what each of the others waits on', async () => {
    const subTasks = [
      { subTask: 'Contracts', dependsOn: [] },
      { subTask: 'Read the file', dependsOn: ['ST-01'] },
      { subTask: 'Show the progress', dependsOn: ['ST-01'] },
      { subTask: 'Import', dependsOn: ['ST-02', 'ST-03'] },
    ];
    writeFileSync(draft, JSON.stringify(draftWithSubTasks(subTasks)));
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    await tickets('subtask', 'set', 'TASK-0001', 'ST-01', 'in progress');
    expect((await tickets('subtask', 'list-ready', 'TASK-0001')).stdout).toBe(
      '(none)\nwaiting:\n' +
        'ST-02  Read the file  ← ST-01 (in progress)\n' +
        'ST-03  Show the progress  ← ST-01 (in progress)\n' +
        'ST-04  Import  ← ST-02 (todo), ST-03 (todo)\n',
    );
    await tickets('subtask', 'set', 'TASK-0001', 'ST-01', 'done');
    await tickets('subtask', 'set', 'TASK-0001', 'ST-03', 'in progress');
    expect((await tickets('subtask', 'list-ready', 'task-1')).stdout).toBe(
      'ST-02  Read the file\nwaiting:\nST-04  Import  ← ST-02 (todo), ST-03 (in progress)\n',
    );
    const json = JSON.parse((await tickets('subtask', 'list-ready', 'TASK-0001', '--json')).stdout);
    expect(json).toEqual({
      ready: [{ id: 'ST-02', subTask: 'Read the file', dependsOn: ['ST-01'], status: 'todo' }],
      waiting: [
        {
          id: 'ST-04',
          subTask: 'Import',
          dependsOn: ['ST-02', 'ST-03'],
          status: 'todo',
          waitingOn: [
            { id: 'ST-02', status: 'todo' },
            { id: 'ST-03', status: 'in progress' },
          ],
        },
      ],
    });
    expect(await tickets('subtask', 'list-ready', 'TASK-0009')).toMatchObject({
      stderr: 'ticket TASK-0009 not found\n',
      code: 1,
    });
  });

  it('subtask add --depends-on is repeatable, and subtask set holds a waiting one back', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    const add = (...args: string[]) => tickets('subtask', 'add', 'TASK-0001', ...args, '--yes');
    await add('Write the tests', '--depends-on', 'ST-01', '--depends-on', 'ST-02');
    await add('Write the notes');
    const shown = JSON.parse((await tickets('get', 'TASK-0001', '--json')).stdout);
    expect(shown.subTasks.map((s: { dependsOn: string[] }) => s.dependsOn)).toEqual([
      [],
      ['ST-01'],
      ['ST-01', 'ST-02'],
      [],
    ]);
    expect(await add('Ship it', '--depends-on', 'ST-09')).toMatchObject({
      stderr: 'ST-05 depends on ST-09, which is not a sub task of this ticket\n',
      code: 1,
    });
    expect(await tickets('subtask', 'set', 'TASK-0001', 'ST-03', 'in progress')).toMatchObject({
      stderr:
        'ST-03 cannot start: it depends on ST-01 (todo), ST-02 (todo), and each must be done first\n',
      code: 1,
    });
  });

  it('list leaves Done out and says so, and list-ready names what blocks each ticket', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    const second = (over: Record<string, unknown>) =>
      writeFileSync(draft, JSON.stringify(ticketDraft(over)));
    second({ name: 'Second', depends_on: ['TASK-0001'] });
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    second({ name: 'Third' });
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    expect((await tickets('list-ready')).stdout).toBe(
      'Ready:\n  TASK-0001  Channel opt-in\n  TASK-0003  Third\n\n' +
        'Blocked:\n  TASK-0002  Second  ← TASK-0001\n',
    );
    grantApproval(dir, 'TASK-0001', 'done');
    await tickets('set-status', 'TASK-0001', 'Done');
    const open = (await tickets('list')).stdout;
    expect(open).not.toContain('TASK-0001');
    expect(open).toContain('(Done tickets not fetched — pass --all)');
    const all = (await tickets('list', '--all')).stdout;
    expect(all).toMatch(/TASK-0001 {2}Done/);
    expect(all).not.toContain('not fetched');
    expect((await tickets('list-ready')).stdout).toContain('Blocked:\n  (none)');
    expect((await tickets('show', 'TASK-0001')).stdout).toContain('TASK-0001  (Done)');
  });

  it('deps prints and adds dependencies, and link-pr records the pull request', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    expect((await tickets('deps', 'TASK-0002')).stdout).toBe('TASK-0002 deps: (none)\n');
    expect((await tickets('deps', 'TASK-0002', '--add', 'TASK-0001')).stdout).toBe(
      'TASK-0002 deps: TASK-0001\n',
    );
    expect((await tickets('link-pr', 'TASK-0002', '42')).stdout).toBe('TASK-0002 ↔ 42\n');
    expect((await tickets('get', 'TASK-0002')).stdout).toContain('pr: 42');
  });

  it('start says the branch is local only, and cuts none without --yes', async () => {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001');
    await tickets('start', 'TASK-0001');
    expect(git('branch', '--list', 'slice/*')).toBe('');
    expect((await tickets('start', 'TASK-0001', '--yes')).stdout).toContain(
      '(local only — push it before `kodi pr create`, or re-run with --push)',
    );
    expect(git('branch', '--list', 'slice/*')).toContain('slice/task-0001');
  });

  it('every command that changes a ticket takes --yes', () => {
    const program = new Command();
    registerTicketsCommand(program);
    const group = program.commands.find((c) => c.name() === 'tickets')!;
    const all = [
      ...group.commands,
      ...group.commands.find((c) => c.name() === 'subtask')!.commands,
      ...group.commands.find((c) => c.name() === 'worktree')!.commands,
    ];
    const reads = all.filter((c) => !c.options.some((o) => o.long === '--yes'));
    expect(reads.map((c) => c.name())).toEqual([
      'list',
      'iterations',
      'list-ready',
      'tree',
      'get',
      'next-id',
      'subtask',
      'worktree',
      'list-ready',
      'list',
    ]);
  });

  it('create refuses a draft with no sub task', async () => {
    writeFileSync(draft, JSON.stringify(draftWithSubTasks([])));
    expect(await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes')).toEqual({
      stdout: '',
      stderr: 'a ticket needs at least one sub task\n',
      code: 1,
    });
  });

  /** A ticket started, every sub task done, and handed off for review. */
  async function handOff(key: string) {
    await tickets('start', key, '--yes');
    await tickets('subtask', 'set', key, 'ST-01', 'done', '--yes');
    await tickets('subtask', 'set', key, 'ST-02', 'done', '--yes');
    await tickets('hand-off', key, '--yes');
  }
  /** TASK-0001 created, and taken to review. */
  async function toReview() {
    await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
    await handOff('TASK-0001');
  }
  const frontMatter = async () =>
    JSON.parse((await tickets('get', 'TASK-0001', '--json')).stdout).frontMatter;
  const statusOfTicket = async () =>
    JSON.parse((await tickets('get', 'TASK-0001', '--json')).stdout).status;

  it('Done needs the approval token of the human answer, and records the approver', async () => {
    await toReview();
    const agent = await tickets('set-status', 'TASK-0001', 'Done', '--yes');
    expect(agent.code).toBe(1);
    expect(agent.stderr).toContain(
      `refused: Done is the human's sign-off on merge — TASK-0001 needs the human's "Approve" ` +
        `on the approval question (done). Ask it, then run this command again.`,
    );
    expect(agent.stderr).toContain('the approval hook recorded nothing');
    expect(agent.stderr).not.toMatch(/(^|\s)--[a-z]/);
    expect(await statusOfTicket()).toBe('To review');

    // No option stands in for the token.
    const program = new Command();
    registerTicketsCommand(program);
    const setStatusCommand = program.commands
      .find((c) => c.name() === 'tickets')!
      .commands.find((c) => c.name() === 'set-status')!;
    expect(setStatusCommand.options.map((o) => o.long)).toEqual(['--yes', '--json']);

    grantApproval(dir, 'TASK-0001', 'approve');
    expect((await tickets('set-status', 'TASK-0001', 'Done', '--yes')).code).toBe(1);

    grantApproval(dir, 'TASK-0001', 'done');
    expect((await tickets('set-status', 'task-1', 'Done', '--yes')).stdout).toBe(
      'TASK-0001 → Done\n',
    );
    const fm = await frontMatter();
    expect(fm).toMatchObject({ status: 'Done', approved_by: 't <t@example.com>' });
    expect(fm.approved_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)$/);
    expect(hasApproval(dir, 'TASK-0001', 'done')).toBe(false);
  });

  it('Done refuses an expired token, or one for changed content', async () => {
    await toReview();
    grantApproval(dir, 'TASK-0001', 'done', new Date(Date.now() - 11 * 60 * 1000));
    expect((await tickets('set-status', 'TASK-0001', 'Done', '--yes')).stderr).toContain(
      'the approval of TASK-0001 (done) expired',
    );
    grantApproval(dir, 'TASK-0001', 'done');
    await tickets('subtask', 'add', 'TASK-0001', 'One more thing', '--yes');
    expect((await tickets('set-status', 'TASK-0001', 'Done', '--yes')).stderr).toContain(
      'TASK-0001 changed after the human approved it',
    );
    expect(hasApproval(dir, 'TASK-0001', 'done')).toBe(false);
    expect(await statusOfTicket()).toBe('To review');
  });

  it('Done with no git identity refuses before writing and keeps the token', async () => {
    await toReview();
    grantApproval(dir, 'TASK-0001', 'done');
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(dir, 'no-global-config'));
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
    git('config', '--unset', 'user.name');
    const refused = await tickets('set-status', 'TASK-0001', 'Done', '--yes');
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain(
      'refused: TASK-0001 cannot record its approver: git user.name or user.email is not set. ' +
        'Run git config user.name',
    );
    expect(await statusOfTicket()).toBe('To review');
    expect(hasApproval(dir, 'TASK-0001', 'done')).toBe(true);

    git('config', 'user.name', 't');
    expect((await tickets('set-status', 'TASK-0001', 'Done', '--yes')).stdout).toBe(
      'TASK-0001 → Done\n',
    );
  });

  it('a ticket that leaves Done loses its approver', async () => {
    await toReview();
    grantApproval(dir, 'TASK-0001', 'done');
    await tickets('set-status', 'TASK-0001', 'Done', '--yes');
    await tickets('set-status', 'TASK-0001', 'To review', '--yes');
    expect(await frontMatter()).not.toHaveProperty('approved_by');
    expect(await frontMatter()).not.toHaveProperty('approved_at');
  });

  describe('the memory of a ticket', () => {
    const file = (key: string) =>
      join(dir, '.git', 'kodi', 'task-memory', `${key.toLowerCase()}.sqlite`);
    const remember = (key: string) =>
      addEntry(dir, key, { author: 'judge', type: 'notice', text: 'Returned' });
    /** Write the status by hand, as a merge that brings the ticket file in does. */
    async function setByHand(key: string, status: string) {
      const { path } = JSON.parse((await tickets('get', key, '--json')).stdout);
      writeFileSync(path, readFileSync(path, 'utf-8').replace(/^status: .*$/m, status));
    }
    async function createTickets(count: number) {
      for (let i = 0; i < count; i++) {
        await tickets('create', '-f', draft, '--hld', 'HLD-0001', '--yes');
      }
    }

    it('goes when the ticket moves to Done, not on another move or a refusal', async () => {
      await createTickets(1);
      remember('TASK-0001');
      await handOff('TASK-0001');
      await tickets('set-status', 'TASK-0001', 'Done', '--yes');
      expect(existsSync(file('TASK-0001'))).toBe(true);

      grantApproval(dir, 'TASK-0001', 'done');
      expect(await tickets('set-status', 'task-1', 'Done', '--yes')).toEqual({
        stdout: 'TASK-0001 → Done\ndeleted the memory of TASK-0001\n',
        stderr: '',
        code: 0,
      });
      expect(existsSync(file('TASK-0001'))).toBe(false);

      await tickets('set-status', 'TASK-0001', 'To review', '--yes');
      grantApproval(dir, 'TASK-0001', 'done');
      const json = await tickets('set-status', 'TASK-0001', 'Done', '--yes', '--json');
      expect(JSON.parse(json.stdout)).toMatchObject({ status: 'Done', memoryDeleted: [] });
    });

    it('that cannot be deleted is named, and the move to Done stands', async () => {
      await createTickets(2);
      await handOff('TASK-0001');
      mkdirSync(join(file('TASK-0001'), 'held'), { recursive: true });
      grantApproval(dir, 'TASK-0001', 'done');
      const moved = await tickets('set-status', 'TASK-0001', 'Done', '--yes');
      expect(moved).toMatchObject({ stdout: 'TASK-0001 → Done\n', code: 0 });
      expect(moved.stderr).toMatch(/^the memory of TASK-0001 could not be deleted: .+\n$/);
      expect(await statusOfTicket()).toBe('Done');

      // The start stands too, and the one after it succeeds.
      const failed = await tickets('start', 'TASK-0002', '--yes');
      expect(failed.code).toBe(0);
      expect(failed.stdout).toContain('TASK-0002 → In progress');
      expect(failed.stderr).toMatch(/^the memory of TASK-0001 could not be deleted: .+\n$/);
      rmSync(join(file('TASK-0001'), 'held'), { recursive: true });
      rmSync(file('TASK-0001'), { recursive: true });
      writeFileSync(file('TASK-0001'), '');
      expect((await tickets('start', 'TASK-0002', '--yes')).stdout).toContain(
        'deleted the memory of TASK-0001',
      );
    });

    it('goes at the next start when its ticket became Done another way', async () => {
      await createTickets(6);
      for (const n of [1, 2, 3, 4, 5, 6]) remember(`TASK-000${n}`);
      await setByHand('TASK-0001', 'status: Done');
      await setByHand('TASK-0002', 'status: Done');
      await setByHand('TASK-0003', 'status: To review');
      await setByHand('TASK-0004', 'state: Done');
      await tickets('delete', 'TASK-0005', '--yes');

      // Neither a dry run nor a refusal cleans up.
      await tickets('start', 'TASK-0006');
      await tickets('start', 'TASK-0009', '--yes');
      expect(existsSync(file('TASK-0001'))).toBe(true);

      const started = await tickets('start', 'TASK-0006', '--yes');
      expect(started.code).toBe(0);
      expect(started.stdout).toBe(
        'TASK-0006 → In progress\nbranch: slice/task-0006\n' +
          '(local only — push it before `kodi pr create`, or re-run with --push)\n' +
          'deleted the memory of TASK-0001\ndeleted the memory of TASK-0002\n',
      );
      expect(started.stderr).toBe(
        'kept the memory of TASK-0004: its status cannot be read\n' +
          'kept the memory of TASK-0005: there is no such ticket here\n',
      );
      const left = [1, 2, 3, 4, 5, 6].filter((n) => existsSync(file(`TASK-000${n}`)));
      expect(left).toEqual([3, 4, 5, 6]);

      remember('TASK-0001');
      const json = await tickets('start', 'TASK-0006', '--yes', '--json');
      expect(JSON.parse(json.stdout).memoryDeleted).toEqual(['TASK-0001']);
    });

    it('is kept when the board cannot say where its ticket stands', async () => {
      await createTickets(2);
      remember('TASK-0001');
      await setByHand('TASK-0001', 'status: Done');
      const list = vi.spyOn(LocalTicketProvider.prototype, 'list');
      list.mockRejectedValueOnce(new Error('out of reach'));
      expect(await tickets('start', 'TASK-0002', '--yes')).toMatchObject({
        code: 0,
        stderr:
          'the memory of tickets that are Done was not looked for, so it is kept ' +
          '(TASK-0001): out of reach\n',
      });
      // A remote board that answers, but does not hold that ticket.
      list.mockImplementationOnce(async function (this: LocalTicketProvider) {
        Object.assign(this, { name: 'azure' });
        return [];
      });
      expect((await tickets('start', 'TASK-0002', '--yes')).stderr).toBe(
        'kept the memory of TASK-0001: its status cannot be read\n',
      );
      expect(existsSync(file('TASK-0001'))).toBe(true);
    });
  });

  it('no longer has the commands and flags that left', async () => {
    await expect(tickets('waves', '--from', '1', '--to', '2')).rejects.toThrow(/unknown command/);
    await expect(tickets('subtask', 'promote', 'TASK-0001', 'ST-01')).rejects.toThrow(
      "error: unknown command 'promote'",
    );
    await expect(tickets('start', 'TASK-0001', '--autopilot', 'x')).rejects.toThrow(
      /unknown option/,
    );
    await expect(tickets('start', 'TASK-0001', '--no-branch')).rejects.toThrow(/unknown option/);
    await expect(
      tickets('create', '-f', draft, '--hld', 'HLD-0001', '--track', 'risky'),
    ).rejects.toThrow(/unknown option/);
  });
});

describe('writing a ticket into an iteration', () => {
  const setIteration = vi.fn(async (key: string, iteration: string) => ({ key, iteration }));
  const provider = { setIteration } as never;
  beforeEach(() => {
    setIteration.mockReset();
    setIteration.mockImplementation(async (key, iteration) => ({ key, iteration }));
  });

  it('schedules the ticket once written, and only when an iteration is given', async () => {
    const written = { key: 'TASK-0001' } as never;
    expect(await writeAndSchedule(provider, async () => written)).toBe(written);
    expect(setIteration).not.toHaveBeenCalled();
    await writeAndSchedule(provider, async () => written, 'Sprint 3');
    expect(setIteration.mock.calls).toEqual([['TASK-0001', 'Sprint 3']]);
  });

  it('still schedules a ticket whose sub tasks could not be linked, then refuses', async () => {
    const unlinked = async () => {
      throw new SubTasksNotLinked('TASK-0001', ['ST-02 → ST-01 could not be linked: no']);
    };
    await expect(writeAndSchedule(provider, unlinked, 'Sprint 3')).rejects.toThrow(
      /^TASK-0001 was written, but ST-02 → ST-01 could not be linked: no$/,
    );
    expect(setIteration).toHaveBeenCalledTimes(1);
    const refused = async () => {
      throw new Error('no such draft');
    };
    await expect(writeAndSchedule(provider, refused, 'Sprint 3')).rejects.toThrow('no such draft');
    expect(setIteration).toHaveBeenCalledTimes(1);
  });

  it('says the ticket was written when it could not be scheduled, linked or not', async () => {
    setIteration.mockRejectedValue(new Error('az: token expired'));
    const notScheduled =
      'TASK-0001 was written, but it could not be scheduled in "Sprint 3": az: token expired';
    const written = async () => ({ key: 'TASK-0001' }) as never;
    await expect(writeAndSchedule(provider, written, 'Sprint 3')).rejects.toThrow(
      new Refused(notScheduled),
    );
    await expect(
      writeAndSchedule({ setIteration, dryRun: true } as never, written, 'Sprint 3'),
    ).rejects.toThrow(
      new Refused('(dry-run) TASK-0001 could not be scheduled in "Sprint 3": az: token expired'),
    );
    const unlinked = async () => {
      throw new SubTasksNotLinked('TASK-0001', ['ST-02 → ST-01 could not be linked: no']);
    };
    await expect(writeAndSchedule(provider, unlinked, 'Sprint 3')).rejects.toThrow(
      new Refused(
        `TASK-0001 was written, but ST-02 → ST-01 could not be linked: no\n${notScheduled}`,
      ),
    );
  });
});
