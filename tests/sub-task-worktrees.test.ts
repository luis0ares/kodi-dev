import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildCli, type BuiltCli } from './helpers/built-cli.js';
import {
  ticketTemplate,
  worktreeProject,
  type ProjectOptions,
  type WorktreeProject,
} from './helpers/worktree-project.js';

let built: BuiltCli;
let template: string;
let p: WorktreeProject;

/** A started ticket in a repository of its own. */
function project(options: Partial<ProjectOptions> = {}): WorktreeProject {
  p = worktreeProject({ template, cli: built.cli, ...options });
  return p;
}

beforeAll(async () => {
  built = await buildCli();
  template = await ticketTemplate();
}, 60_000);
afterAll(() => {
  built?.clean();
  if (template) rmSync(template, { recursive: true, force: true });
});
afterEach(() => p.clean());

const commits = () => Number(p.git('rev-list', '--count', 'slice/task-0001'));
const done = (ref: string) => p.ok('subtask', 'set', 'TASK-0001', ref, 'done', '--yes');
const isLink = (path: string) => lstatSync(path).isSymbolicLink();
const statusOf = (at: string) => p.gitIn(at, 'status', '--porcelain').trim();

/** Nothing of `ref` is left but its one commit, and only the ticket file may be modified. */
function expectMerged(ref: string, files: string[], before: number) {
  expect(commits()).toBe(before + 1);
  expect(p.git('log', '-1', '--name-only', '--format=').split('\n').sort()).toEqual(files.sort());
  expect(p.git('branch', '--list', 'subtask/*')).toBe('');
  expect(p.git('worktree', 'list').split('\n')).toHaveLength(1);
  expect(existsSync(p.pathOf(ref))).toBe(false);
  expect(readdirSync(join(p.top, '.git')).filter((f) => f.startsWith('kodi-'))).toEqual([]);
}

describe('cutting a worktree', { timeout: 60_000 }, () => {
  it('cuts the branch from the ticket branch, links .env and prints path and branch', () => {
    project();
    const r = p.kodi('worktree', 'add', 'task-1', 'st-1', '--yes');
    expect(r).toMatchObject({ code: 0 });
    expect(r.stdout).toBe(
      `TASK-0001 ST-01\nworktree: ${p.pathOf('ST-01')}\nbranch: subtask/task-0001-st-01\n`,
    );
    expect(r.stderr).toContain('link .env');
    expect(p.git('rev-parse', p.branchOf('ST-01'))).toBe(p.git('rev-parse', 'slice/task-0001'));
    expect(isLink(join(p.pathOf('ST-01'), '.env'))).toBe(true);
    expect(readFileSync(join(p.pathOf('ST-01'), '.env'), 'utf-8')).toBe('SECRET=1\n');
    expect(p.list()).toEqual([
      {
        ref: 'ST-01',
        state: 'open',
        branch: 'subtask/task-0001-st-01',
        path: p.pathOf('ST-01'),
        tip: p.git('rev-parse', 'slice/task-0001'),
        uncommitted: false,
      },
    ]);
    const text = p.ok('worktree', 'list', 'TASK-0001').trim();
    expect(text.split(/\s{2,}/)).toEqual([
      'ST-01',
      'open',
      'subtask/task-0001-st-01',
      p.pathOf('ST-01'),
    ]);
  });

  it('changes nothing without --yes, and says what it would do', () => {
    project({ config: 'worktreeCommands: [touch made]\n' });
    const before = p.snapshot();
    const add = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01');
    expect(add.code).toBe(0);
    for (const part of ['worktree add', 'link .env', 'run touch made']) {
      expect(add.stderr).toContain(part);
    }
    expect(p.snapshot()).toBe(before);

    p.add('ST-01');
    const sha = p.work('ST-01');
    const cut = p.snapshot();
    const merge = p.kodi('worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha);
    expect(merge).toMatchObject({ code: 0 });
    expect(merge.stdout).toContain('(dry-run) would merge ST-01 into slice/task-0001');
    const remove = p.kodi('worktree', 'remove', 'TASK-0001', 'ST-01', '--discard');
    expect(remove.stdout).toContain(`(dry-run) would remove: ${p.pathOf('ST-01')}`);
    expect(p.snapshot()).toBe(cut);
  });

  it('cuts beside the others, never inside one, from the worktree of the ticket', () => {
    project();
    p.git('switch', '-q', 'main');
    p.git('branch', '-q', '-D', 'slice/task-0001');
    p.ok('start', 'TASK-0001', '--worktree', '--yes');
    const own = join(p.root, '.claude', 'worktrees', 'slice-task-0001');
    const here = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes');
    expect(here.code).toBe(1);
    expect(here.stderr).toBe(`run this in the checkout of slice/task-0001: ${own}\n`);
    const r = p.kodiIn(own, ['worktree', 'add', 'TASK-0001', 'ST-01', '--yes', '--json']);
    expect(JSON.parse(r.stdout)).toMatchObject({ path: p.pathOf('ST-01'), state: 'open' });

    // Both copies of the ticket moved: the one started from, and the one now worked on.
    for (const at of [p.root, own]) {
      const ticket = JSON.parse(p.kodiIn(at, ['get', 'TASK-0001', '--json']).stdout);
      expect(ticket.status).toBe('In progress');
    }

    // Its own linked .env, here not even ignored, does not stop a merge.
    const sha = p.work('ST-01');
    writeFileSync(join(p.top, '.git', 'info', 'exclude'), '');
    p.gitIn(own, 'rm', '-q', '.gitignore');
    p.gitIn(own, 'commit', '-q', '-m', 'ignore nothing');
    expect(statusOf(own)).toContain('?? .env');
    const merged = p.kodiIn(own, [
      ...['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha, '--yes'],
    ]);
    expect(merged).toMatchObject({ code: 0, stderr: '' });
    expect(p.gitIn(own, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('.env');
  });

  it('keeps the project folder when the project is inside the repository', () => {
    project({
      folder: 'apps/api',
      config: 'worktreeLinks: [.env, config/local]\nworktreeCommands: [pwd > where.log]\n',
    });
    p.write(join(p.root, 'config', 'local', 'a.json'), '{}');
    p.write(join(p.top, '.git', 'info', 'exclude'), 'where.log\napps/api/config/local\n');
    const at = p.add('ST-01');
    expect(at).toBe(join(p.pathOf('ST-01'), 'apps', 'api'));
    expect(readFileSync(join(at, 'where.log'), 'utf-8').trim()).toBe(at);
    expect(isLink(join(at, 'config', 'local'))).toBe(true);
    const before = commits();
    expect(p.merge('ST-01', p.work('ST-01'))).toMatchObject({ code: 0 });
    expectMerged('ST-01', ['apps/api/ST-01.txt'], before);
    expect(p.read('config/local/a.json')).toBe('{}');
  });

  it('refuses what the ticket cannot start', () => {
    project();
    const add = (ref: string, key = 'TASK-0001') => p.kodi('worktree', 'add', key, ref, '--yes');
    const before = p.snapshot();
    const refusals: Array<[string, string]> = [
      ['ST-03', 'ST-03 cannot start: it depends on ST-01 (todo), and each must be done first'],
      ['ST-09', 'TASK-0001 has no sub task ST-09'],
      ['../x', 'TASK-0001 has no sub task ../x'],
      ['WHOLE', 'TASK-0001 has sub tasks: name one of them'],
      ['FIX-01', 'TASK-0001 still has open sub tasks: ST-01 (todo), ST-02 (todo), ST-03 (todo)'],
    ];
    for (const [ref, message] of refusals) {
      expect(add(ref)).toMatchObject({ code: 1, stdout: '', stderr: `${message}\n` });
    }
    expect(add('ST-01', 'TASK-0002').stderr).toBe(
      'slice/task-0002 does not exist: start TASK-0002 first\n',
    );
    expect(p.snapshot()).toBe(before);

    p.git('branch', 'slice/task-0002');
    p.git('switch', '-q', 'slice/task-0002');
    expect(add('ST-01', 'TASK-0002').stderr).toBe(
      'TASK-0002 is Pending: a sub task worktree needs a started ticket\n',
    );
  });

  it('numbers the fixes of a ticket from the last one on its branch', () => {
    project();
    for (const ref of ['ST-01', 'ST-02', 'ST-03']) done(ref);
    expect(p.kodi('worktree', 'add', 'TASK-0001', 'FIX-02', '--yes').stderr).toBe(
      'the next fix of TASK-0001 is FIX-01, not FIX-02\n',
    );
    p.add('FIX-01');
    expect(p.merge('FIX-01', p.work('FIX-01')).code).toBe(0);
    expect(p.git('log', '-1', '--format=%s')).toBe(
      'TASK-0001 FIX-01: fix what the final review found',
    );
    p.add('FIX-02');
    expect(p.list().map((x) => [x.ref, x.state])).toEqual([
      ['FIX-01', 'merged'],
      ['FIX-02', 'open'],
    ]);
  });

  it('serves a ticket sent back from review, for its open sub tasks and their fixes', () => {
    project();
    for (const ref of ['ST-01', 'ST-02', 'ST-03']) done(ref);
    p.ok('hand-off', 'TASK-0001', '--yes');
    p.ok('subtask', 'add', 'TASK-0001', 'Change the label', '--yes');
    p.add('ST-04');
    done('ST-04');
    p.add('FIX-01');
    p.write(p.ticketFile, readFileSync(p.ticketFile, 'utf-8').replace('To review', 'Done'));
    expect(p.kodi('worktree', 'add', 'TASK-0001', 'ST-04', '--yes').stderr).toBe(
      'TASK-0001 is Done: a sub task worktree needs a started ticket\n',
    );
  });

  it('builds an old ticket with no sub task as a whole', () => {
    project();
    const text = readFileSync(p.ticketFile, 'utf-8');
    writeFileSync(p.ticketFile, text.replace(/^\| ST-\d+ .*\n/gm, ''));
    const before = commits();
    p.add('WHOLE');
    expect(p.merge('WHOLE', p.work('WHOLE')).code).toBe(0);
    expectMerged('WHOLE', ['WHOLE.txt'], before);
    expect(p.git('log', '-1', '--format=%s')).toBe('TASK-0001 WHOLE: Channel opt-in');
  });

  it('touches nothing in a folder that is not the worktree', () => {
    project();
    p.write(join(p.pathOf('ST-01'), 'mine.txt'), 'mine\n');
    const r = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes');
    expect(r).toMatchObject({
      code: 1,
      stderr: `${p.pathOf('ST-01')} exists and is not the worktree of ST-01: move it away\n`,
    });
    expect(readdirSync(p.pathOf('ST-01'))).toEqual(['mine.txt']);
    expect(p.git('branch', '--list', 'subtask/*')).toBe('');
  });
});

describe('preparing a worktree', { timeout: 60_000 }, () => {
  it('links, then runs the commands in order, and keeps stdout for the answer', () => {
    project({
      config:
        'worktreeLinks: [shared, app.txt]\n' +
        'worktreeCommands:\n  - echo one; cat shared/a > made.log\n  - echo two >> made.log\n',
    });
    p.write(join(p.top, '.git', 'info', 'exclude'), 'shared\n*.log\n');
    p.write(join(p.root, 'shared', 'a'), 'linked\n');
    const r = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes', '--json');
    expect(JSON.parse(r.stdout)).toMatchObject({ ref: 'ST-01', state: 'open' });
    expect(r.stderr).toMatch(/link shared[\s\S]*run echo one[\s\S]*one\n[\s\S]*run echo two/);
    const at = p.pathOf('ST-01');
    expect(readFileSync(join(at, 'made.log'), 'utf-8')).toBe('linked\ntwo\n');
    // A tracked file is already there, so no link takes its place; .env was not listed.
    expect(isLink(join(at, 'app.txt'))).toBe(false);
    expect(existsSync(join(at, '.env'))).toBe(false);
  });

  it('links .env when only commands are set, and nothing when the list is empty', () => {
    project({ config: 'worktreeCommands: ["true"]\n' });
    expect(isLink(join(p.add('ST-01'), '.env'))).toBe(true);
    p.write(join(p.root, '.claude', 'kodi-dev.yaml'), 'provider: local\nworktreeLinks: []\n');
    expect(existsSync(join(p.add('ST-02'), '.env'))).toBe(false);
  });

  it('skips the default .env when there is none', () => {
    project();
    unlinkSync(join(p.root, '.env'));
    expect(existsSync(join(p.add('ST-01'), '.env'))).toBe(false);
    expect(p.list()[0].state).toBe('open');
  });

  it('stops at a path that does not exist, keeps the worktree, and prepares it again', () => {
    project({ config: 'worktreeLinks: [local.json]\nworktreeCommands: [echo ran >> ran.log]\n' });
    p.write(join(p.top, '.git', 'info', 'exclude'), 'ran.log\nlocal.json\n');
    const add = () => p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes');
    expect(add()).toMatchObject({
      code: 1,
      stdout: '',
      stderr:
        'cannot prepare ST-01: worktreeLinks names local.json, ' +
        `which does not exist in ${p.root}\n`,
    });
    expect(p.list()).toMatchObject([{ ref: 'ST-01', state: 'unprepared' }]);
    p.write(join(p.root, 'local.json'), '{}');
    expect(add().code).toBe(0);
    expect(add().code).toBe(0);
    expect(readFileSync(join(p.pathOf('ST-01'), 'ran.log'), 'utf-8')).toBe('ran\n');
  });

  it('stops at the command that fails, after its output', () => {
    project({ config: 'worktreeCommands: [echo broken >&2; exit 3, touch later]\n' });
    const r = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes');
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/broken\ncannot prepare ST-01: "echo broken >&2; exit 3" exited 3\n$/);
    expect(existsSync(join(p.pathOf('ST-01'), 'later'))).toBe(false);
    expect(p.list()).toMatchObject([{ state: 'unprepared' }]);
  });

  it('refuses a key that is not valid before it cuts anything', () => {
    project({ config: 'engineers: 0\n' });
    const r = p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes');
    expect(r).toMatchObject({
      code: 1,
      stderr: 'kodi-dev.yaml: engineers must be a whole number, 1 or more\n',
    });
    expect(p.git('branch', '--list', 'subtask/*')).toBe('');
  });

  it('prepares the worktree of the ticket before the ticket moves', () => {
    project();
    p.git('switch', '-q', 'main');
    p.git('branch', '-q', '-D', 'slice/task-0001');
    p.write(
      join(p.root, '.claude', 'kodi-dev.yaml'),
      'provider: local\nworktreeCommands: [test -e ready, echo ok > ok.log]\n',
    );
    const own = join(p.root, '.claude', 'worktrees', 'slice-task-0001');
    const start = (...more: string[]) => p.kodi('start', 'TASK-0001', '--worktree', ...more);
    const status = () => JSON.parse(p.ok('get', 'TASK-0001', '--json')).status;
    const before = p.snapshot();
    p.ok('set-status', 'TASK-0001', 'Pending', '--yes');
    const dry = start();
    expect(dry.stderr).toContain('run test -e ready');
    expect(existsSync(own)).toBe(false);
    p.git('checkout', '-q', '--', p.ticketFile);
    expect(p.snapshot()).toBe(before);

    p.ok('set-status', 'TASK-0001', 'Pending', '--yes');
    const failed = start('--yes', '--push');
    expect(failed.code).toBe(1);
    // Nothing was pushed either: there is no remote, and git never said so.
    expect(failed.stderr).toMatch(/cannot prepare TASK-0001: "test -e ready" exited 1\n$/);
    expect(status()).toBe('Pending');
    expect(isLink(join(own, '.env'))).toBe(true);
    writeFileSync(join(own, 'ready'), '');
    expect(start('--yes').code).toBe(0);
    expect(existsSync(join(own, 'ok.log'))).toBe(true);
    expect(status()).toBe('In progress');
  });

  it('prepares nothing when the ticket is started in place', () => {
    project({ config: 'worktreeCommands: [touch made]\n' });
    p.ok('start', 'TASK-0001', '--yes');
    expect(existsSync(join(p.root, 'made'))).toBe(false);
  });
});

describe('the ticket in its own worktree', { timeout: 60_000 }, () => {
  it('says when its copy could not be moved with the one it was started from', () => {
    project();
    p.git('switch', '-q', 'main');
    p.git('branch', '-q', '-D', 'slice/task-0001');
    p.git('rm', '-q', '--cached', p.ticketFile);
    p.git('commit', '-q', '-m', 'a ticket not committed yet');
    const r = p.kodi('start', 'TASK-0001', '--worktree', '--yes', '--json');
    expect(JSON.parse(r.stdout).status).toBe('In progress');
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/warning: TASK-0001 was not moved in .*slice-task-0001: /);
  });
});

describe('merging', { timeout: 60_000 }, () => {
  it('makes one squash commit with its trailer, then removes worktree and branch', () => {
    project();
    p.add('ST-01');
    p.work('ST-01', 'a.txt');
    const sha = p.work('ST-01', 'b.txt');
    const before = commits();
    const r = p.merge('ST-01', sha.slice(0, 8), '--json');
    expect(r).toMatchObject({ code: 0, stderr: '' });
    expectMerged('ST-01', ['a.txt', 'b.txt'], before);
    expect(JSON.parse(r.stdout)).toEqual({
      ref: 'ST-01',
      commit: p.git('rev-parse', 'HEAD'),
      merged: sha,
      already: false,
      removed: [p.pathOf('ST-01'), p.branchOf('ST-01')],
    });
    expect(p.git('log', '-1', '--format=%B')).toBe(
      `TASK-0001 ST-01: Build part 01\n\nKodi-Subtask: TASK-0001/ST-01 ${sha}`,
    );
    expect(p.git('status', '--porcelain')).toBe('');
    expect(p.read('.env')).toBe('SECRET=1\n');
    expect(p.list()).toEqual([{ ref: 'ST-01', state: 'merged' }]);

    const again = p.merge('ST-01', sha);
    expect(again.stdout).toContain('ST-01 was already on slice/task-0001');
    expect(commits()).toBe(before + 1);
    expect(p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes').stderr).toBe(
      `ST-01 is already on slice/task-0001 (${p.git('rev-parse', 'HEAD').slice(0, 7)})\n`,
    );
  });

  it('leaves the ticket file as it is, staged or not, and out of the commit', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01');
    p.ok('subtask', 'set', 'TASK-0001', 'ST-01', 'in progress', '--yes');
    p.git('add', p.ticketFile);
    p.ok('subtask', 'set', 'TASK-0001', 'ST-02', 'in progress', '--yes');
    const [staged, unstaged] = [p.git('diff', '--cached'), p.git('diff')];
    const before = commits();
    expect(p.merge('ST-01', sha).code).toBe(0);
    expectMerged('ST-01', ['ST-01.txt'], before);
    expect([p.git('diff', '--cached'), p.git('diff')]).toEqual([staged, unstaged]);
  });

  it('on a conflict names the files and changes nothing, until the worktree resolves it', () => {
    project();
    const [one, two] = [p.add('ST-01'), p.add('ST-02')];
    const first = p.work('ST-01', 'app.txt', 'one\nFIRST\nthree\n');
    const second = p.work('ST-02', 'app.txt', 'one\nSECOND\nthree\n');
    expect(one).not.toBe(two);
    expect(p.merge('ST-01', first).code).toBe(0);
    const before = p.snapshot();
    expect(p.merge('ST-02', second)).toMatchObject({
      code: 1,
      stdout: '',
      stderr: 'ST-02 conflicts with slice/task-0001:\napp.txt\n',
    });
    expect(p.snapshot()).toBe(before);

    expect(() => p.gitIn(two, 'merge', '-q', 'slice/task-0001')).toThrow();
    const resolved = p.work('ST-02', 'app.txt', 'one\nFIRST\nSECOND\nthree\n');
    expect(p.merge('ST-02', second).stderr).toBe(
      `ST-02 moved after it was approved: ${second} was approved, ` +
        `${resolved.slice(0, 7)} is the tip\n`,
    );
    const count = commits();
    expect(p.merge('ST-02', resolved).code).toBe(0);
    expectMerged('ST-02', ['app.txt'], count);
    expect(p.read('app.txt')).toBe('one\nFIRST\nSECOND\nthree\n');
  });

  it('goes on when the ticket branch moved with no conflict', () => {
    project();
    p.add('ST-01');
    p.add('ST-02');
    const [one, two] = [p.work('ST-01'), p.work('ST-02')];
    expect(p.merge('ST-02', two).code).toBe(0);
    expect(p.merge('ST-01', one).code).toBe(0);
    expect([p.read('ST-01.txt'), p.read('ST-02.txt')]).toEqual(['ST-01\n', 'ST-02\n']);
  });

  it('refuses, and changes nothing, when something would be lost or left out', () => {
    project();
    const at = p.add('ST-01');
    const refused = (sha: string, message: string) => {
      const before = p.snapshot();
      expect(p.merge('ST-01', sha)).toMatchObject({ code: 1, stdout: '', stderr: `${message}\n` });
      expect(p.snapshot()).toBe(before);
    };
    const start = p.git('rev-parse', 'HEAD');
    refused(start, 'ST-01 has nothing to merge');
    expect(p.merge('ST-02', start).stderr).toBe('ST-02 has nothing to merge\n');
    expect(p.merge('ST-08', start).stderr).toBe('TASK-0001 has no sub task ST-08\n');

    const sha = p.work('ST-01');
    writeFileSync(join(at, 'new.txt'), 'x\n');
    refused(
      sha,
      `ST-01 has uncommitted changes in ${p.pathOf('ST-01')}: commit them and have them checked`,
    );
    unlinkSync(join(at, 'new.txt'));
    refused(
      'HEAD',
      `ST-01 moved after it was approved: HEAD was approved, ${sha.slice(0, 7)} is the tip`,
    );

    writeFileSync(join(p.root, 'app.txt'), 'mine\n');
    writeFileSync(join(p.root, 'note.txt'), 'mine\n');
    refused(sha, 'slice/task-0001 has uncommitted changes: app.txt, note.txt');
    p.git('checkout', '-q', 'app.txt');
    unlinkSync(join(p.root, 'note.txt'));

    p.gitIn(at, 'switch', '-q', '--detach');
    refused(
      sha,
      `${p.pathOf('ST-01')} is not on subtask/task-0001-st-01: switch it back, with its work, first`,
    );
  });

  it('never writes over a file of the ticket checkout that git ignores', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01', 'notes.local');
    p.write(join(p.top, '.git', 'info', 'exclude'), 'notes.local\n');
    writeFileSync(join(p.root, 'notes.local'), 'mine\n');
    expect(p.merge('ST-01', sha).stderr).toBe(
      'ST-01 was not merged: notes.local is here and not in git; move it away\n',
    );
    expect(p.read('notes.local')).toBe('mine\n');
  });

  /** Change the worktree of ST-01 with a shell script, and commit; returns the commit. */
  function shape(script: string): string {
    const at = p.pathOf('ST-01');
    execFileSync('sh', ['-ec', script], { cwd: at, stdio: 'pipe' });
    p.gitIn(at, 'add', '-A', '-f', '.', ':!.env');
    p.gitIn(at, 'commit', '-q', '-m', 'shape');
    return p.gitIn(at, 'rev-parse', 'HEAD').trim();
  }

  it.each([
    ['a file where a folder comes', 'echo mine > local', 'mkdir local; echo x > local/x', 'local'],
    [
      'a link where a folder comes',
      'mkdir ../out; echo mine > ../out/kept; ln -s ../out local',
      'mkdir local; echo x > local/x',
      'local',
    ],
    [
      'a link to a folder that holds the same name',
      'mkdir ../out; echo mine > ../out/x; ln -s ../out local',
      'mkdir -p local/x; echo x > local/x/y',
      'local',
    ],
    [
      'a folder where a file comes',
      'mkdir -p local/a; echo mine > local/a/b',
      'echo x > local',
      'local',
    ],
    [
      'a file in a folder that becomes a file',
      'echo mine > folder/local',
      'rm -r folder; echo x > folder',
      'folder',
    ],
    [
      'a repository where a file comes',
      'echo mine > nested/mine; echo mine >> nested/.git/info/exclude',
      'rmdir nested; echo x > nested',
      'nested',
    ],
  ])('never destroys %s', (_, mine, theirs, named) => {
    project();
    p.write(join(p.top, '.git', 'info', 'exclude'), 'local\n');
    p.write(join(p.root, 'folder', 'tracked'), 'x\n');
    const nested = join(p.root, 'nested');
    mkdirSync(nested);
    p.gitIn(nested, 'init', '-q');
    p.gitIn(
      nested,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      'commit',
      '-qm',
      'x',
      '--allow-empty',
    );
    p.git('add', '.');
    p.git('commit', '-q', '-m', 'more');
    p.add('ST-01');
    const sha = shape(theirs);
    execFileSync('sh', ['-ec', mine], { cwd: p.root });
    const files = () =>
      execFileSync('sh', ['-c', 'grep -r mine . ../out --exclude-dir=.git 2>/dev/null || true'], {
        cwd: p.root,
        encoding: 'utf-8',
      });
    const [before, held] = [p.snapshot(), files()];
    expect(held).not.toBe('');
    expect(p.merge('ST-01', sha)).toMatchObject({
      code: 1,
      stderr: `ST-01 was not merged: ${named} is here and not in git; move it away\n`,
    });
    expect(p.snapshot()).toBe(before);
    expect(files()).toBe(held);
  });

  it('turns a tracked file into a folder, and a tracked folder into a file', () => {
    project();
    p.write(join(p.root, 'folder', 'tracked'), 'x\n');
    p.git('add', '.');
    p.git('commit', '-q', '-m', 'more');
    p.add('ST-01');
    const sha = shape('rm -r folder app.txt; echo x > folder; mkdir app.txt; echo y > app.txt/y');
    p.hook('pre-commit', 'exit 1');
    const before = p.snapshot();
    expect(p.merge('ST-01', sha).code).toBe(1);
    expect(p.snapshot()).toBe(before);
    expect([p.read('folder/tracked'), p.read('app.txt')]).toEqual(['x\n', 'one\ntwo\nthree\n']);
    rmSync(join(p.top, '.git', 'hooks', 'pre-commit'));
    expect(p.merge('ST-01', sha)).toMatchObject({ code: 0, stderr: '' });
    expect([p.read('folder'), p.read('app.txt/y')]).toEqual(['x\n', 'y\n']);
  });

  it.each([
    ['a file it had deleted', 'rm app.txt', 'echo mine > app.txt', 'app.txt'],
    [
      'a folder where it had deleted a file',
      'rm app.txt',
      'mkdir app.txt; echo mine > app.txt/a',
      'app.txt/a',
    ],
    [
      'a file beside what it had added',
      'rm app.txt; mkdir app.txt; echo x > app.txt/x',
      'echo mine > app.txt/local',
      'app.txt/local',
    ],
    ['a file where it had deleted a folder', 'rm -r folder', 'echo mine > folder', 'folder'],
  ])('undoes a killed merge without destroying %s, written since', (_, theirs, mine, kept) => {
    project();
    p.write(join(p.top, '.git', 'info', 'exclude'), 'local\n');
    p.write(join(p.root, 'folder', 'tracked'), 'x\n');
    p.git('add', '.');
    p.git('commit', '-q', '-m', 'more');
    p.add('ST-01');
    const sha = shape(theirs);
    const args = ['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha, '--yes'];
    expect(p.crash('after', 'read-tree -m -u', ...args).signal).toBe('SIGKILL');
    execFileSync('sh', ['-ec', mine], { cwd: p.root });
    const again = p.merge('ST-01', sha);
    expect(p.read(kept)).toBe('mine\n');
    expect(again.code).toBe(1);
    expect(again.stderr).toContain('slice/task-0001 has uncommitted changes: ');
  });

  it('refuses commits that change the ticket file', () => {
    project();
    const at = p.add('ST-01');
    const ticket = p.ticketFile.slice(p.root.length + 1);
    const sha = p.work('ST-01', ticket, `${readFileSync(join(at, ticket), 'utf-8')}\nmore\n`);
    expect(p.merge('ST-01', sha).stderr).toBe(
      'ST-01 changes the ticket file: only the session writes it\n',
    );
  });

  it('keeps linked paths out of the ticket branch, until they are taken out', () => {
    project({ config: 'worktreeLinks: [.env, secrets]\n' });
    p.write(join(p.root, 'secrets', 'key'), 'k\n');
    p.write(join(p.top, '.git', 'info', 'exclude'), '/secrets/\n');
    const at = p.add('ST-01');
    p.work('ST-01');
    // The ignore rule names a folder, so the link to it shows as untracked.
    expect(statusOf(at)).toBe('');
    p.gitIn(at, 'rm', '-q', '--cached', 'secrets');
    p.gitIn(at, 'commit', '-q', '--amend', '--no-edit');
    expect(statusOf(at)).toBe('?? secrets');
    expect(p.list()).toMatchObject([{ uncommitted: false }]);

    p.gitIn(at, 'add', '-f', '.env');
    p.gitIn(at, 'commit', '-q', '-m', 'env');
    const before = p.snapshot();
    const bad = p.gitIn(at, 'rev-parse', 'HEAD').trim();
    expect(p.merge('ST-01', bad).stderr).toBe(
      'ST-01 commits .env, which is linked into the worktree: take it out\n',
    );
    expect(p.snapshot()).toBe(before);

    p.gitIn(at, 'rm', '-q', '--cached', '.env');
    p.gitIn(at, 'commit', '-q', '-m', 'take it out');
    const count = commits();
    expect(p.merge('ST-01', p.gitIn(at, 'rev-parse', 'HEAD').trim())).toMatchObject({ code: 0 });
    expectMerged('ST-01', ['ST-01.txt'], count);
    expect(p.read('secrets/key')).toBe('k\n');
    expect(p.read('.env')).toBe('SECRET=1\n');
  });

  it.each([
    ['fails', 'echo no lint >&2; exit 1', 'no lint'],
    ['rewrites files, then fails', 'echo x >> ST-01.txt; echo x >> app.txt; git add .; exit 1', ''],
    [
      'writes the ticket file, then fails',
      'for f in docs/hld/*/tickets/*; do echo x >> $f; done; git add .; exit 1',
      '',
    ],
    ['commits the ticket file', 'git add .', 'a commit hook put docs/'],
  ])('puts the checkout back when a commit hook %s', (_, script, reason) => {
    project();
    p.add('ST-01');
    p.work('ST-01', 'app.txt', 'changed\n');
    const sha = p.work('ST-01');
    p.ok('subtask', 'set', 'TASK-0001', 'ST-01', 'in progress', '--yes');
    const [before, ticket] = [p.snapshot(), readFileSync(p.ticketFile, 'utf-8')];
    p.hook('pre-commit', script);
    const r = p.merge('ST-01', sha);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(`ST-01 was not merged: ${reason}`);
    expect(readFileSync(p.ticketFile, 'utf-8')).toBe(ticket);
    if (script.includes('tickets/*')) p.git('checkout', '-q', '--', ':(glob)**/task-0002*');
    expect(p.snapshot()).toBe(before);
    rmSync(join(p.top, '.git', 'hooks', 'pre-commit'));
    expect(p.merge('ST-01', sha).code).toBe(0);
  });

  it('puts the checkout back when a hook drops the trailer', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01');
    const before = p.snapshot();
    p.hook('commit-msg', 'echo only this > "$1"');
    expect(p.merge('ST-01', sha).stderr).toContain('a commit hook took out the line');
    expect(p.snapshot()).toBe(before);
  });

  it('keeps the commit and says what is left when the worktree cannot go', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01');
    p.git('worktree', 'lock', p.pathOf('ST-01'));
    const before = commits();
    const r = p.merge('ST-01', sha);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain(
      `ST-01 is on slice/task-0001, but ${p.pathOf('ST-01')} could not be removed: `,
    );
    expect(p.list()).toMatchObject([{ state: 'merged', path: p.pathOf('ST-01') }]);

    // Work done there since then is not lost by running the merge again.
    writeFileSync(join(p.pathOf('ST-01'), 'later.txt'), 'x\n');
    p.git('worktree', 'unlock', p.pathOf('ST-01'));
    expect(p.merge('ST-01', sha).stderr).toContain('it has later work that is not');
    expect(existsSync(join(p.pathOf('ST-01'), 'later.txt'))).toBe(true);
    unlinkSync(join(p.pathOf('ST-01'), 'later.txt'));
    expect(p.merge('ST-01', sha).code).toBe(0);
    expectMerged('ST-01', ['ST-01.txt'], before);
  });
});

describe('a merge that is not alone in the checkout', { timeout: 60_000 }, () => {
  const mergeOf = (ref: string, commit: string) => [
    'worktree',
    'merge',
    'TASK-0001',
    ref,
    '--commit',
    commit,
    '--yes',
  ];
  const commitMine = (file: string) =>
    `git add ${file} && git commit -q --no-verify -m mine --only ${file}`;

  it.each(['rev-parse HEAD', 'merge-tree', 'read-tree -m -u', 'commit --no-status'])(
    'never loses what another merge put on the branch before its "%s"',
    (step) => {
      project();
      p.add('ST-01');
      p.add('ST-02');
      const one = p.work('ST-01', 'app.txt', 'FIRST\n');
      const two = p.work('ST-02', 'app.txt', 'SECOND\n');
      const before = commits();
      const inner = join(p.base, 'inner');
      const other = `"${process.execPath}" "${built.cli}" tickets ${mergeOf('ST-01', one).join(' ')}`;
      const r = p.meanwhile(step, `${other} > "${inner}" 2>&1`, ...mergeOf('ST-02', two));

      expect(commits()).toBe(before + 1);
      expect(p.git('log', '-1', '--format=%s')).toBe('TASK-0001 ST-02: Build part 02');
      expect(r).toMatchObject({ code: 0, stderr: '' });
      expect(readFileSync(inner, 'utf-8')).toBe(
        'another merge runs in this checkout: wait for it to end\n',
      );
      expect(p.git('status', '--porcelain')).toBe('');
      expect(p.list()).toMatchObject([
        { ref: 'ST-01', state: 'open', tip: one },
        { ref: 'ST-02', state: 'merged' },
      ]);
      expect(p.merge('ST-01', one).stderr).toContain('ST-01 conflicts with slice/task-0001');
    },
  );

  it.each([
    ['fails', 'pre-commit', 'exit 1'],
    ['drops the trailer', 'commit-msg', 'echo only this > "$1"'],
  ])('keeps a commit the human made meanwhile when its own %s', (_, hook, script) => {
    project();
    p.add('ST-01');
    p.work('ST-01', 'app.txt', 'changed\n');
    const sha = p.work('ST-01');
    const before = commits();
    p.hook(hook, `git log -1 --format=%s | grep -q mine || exit 0\n${script}`);
    const r = p.meanwhile(
      'commit --no-status',
      `echo mine > mine.txt && ${commitMine('mine.txt')}`,
      ...mergeOf('ST-01', sha),
    );
    expect(r.code).toBe(1);
    expect(r.stderr).toContain('ST-01 was not merged: ');
    expect(commits()).toBe(before + 1);
    expect(p.git('log', '-1', '--format=%s')).toBe('mine');
    expect(p.git('log', '-1', '--name-only', '--format=')).toBe('mine.txt');
    expect(p.git('status', '--porcelain')).toBe('');
    expect([p.read('mine.txt'), p.read('app.txt')]).toEqual(['mine\n', 'one\ntwo\nthree\n']);
    rmSync(join(p.top, '.git', 'hooks', hook));
    expect(p.merge('ST-01', sha).code).toBe(0);
  });

  it('keeps a commit the human made on top of one it takes back', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01');
    const before = commits();
    p.hook('commit-msg', 'echo only this > "$1"');
    const r = p.meanwhile(
      'log -1',
      `echo mine > mine.txt && ${commitMine('mine.txt')}`,
      ...mergeOf('ST-01', sha),
    );
    expect(r.code).toBe(1);
    expect(r.stderr).toMatch(/commit [0-9a-f]{7} stays on slice\/task-0001, which moved after it/);
    expect(commits()).toBe(before + 2);
    expect(p.git('log', '-1', '--format=%s')).toBe('mine');
    expect(p.git('status', '--porcelain')).toBe('');
  });

  it('goes on when the human committed the ticket file meanwhile', () => {
    project();
    p.add('ST-01');
    const sha = p.work('ST-01');
    p.ok('subtask', 'set', 'TASK-0001', 'ST-01', 'in progress', '--yes');
    const before = commits();
    const r = p.meanwhile('commit --no-status', commitMine(p.ticketFile), ...mergeOf('ST-01', sha));
    expect(r).toMatchObject({ code: 0, stderr: '' });
    expect(commits()).toBe(before + 2);
    expect(p.git('log', '-2', '--format=%s').split('\n')).toEqual([
      'TASK-0001 ST-01: Build part 01',
      'mine',
    ]);
    expect(p.git('status', '--porcelain')).toBe('');
  });
});

describe('a run that is killed', { timeout: 120_000 }, () => {
  const steps = ['read-tree -m -u', 'commit --no-status', 'worktree remove', 'update-ref -d'];
  it.each(steps.flatMap((s) => [['before', s] as const, ['after', s] as const]))(
    'a merge killed %s "%s" ends the same when it runs again',
    (when, step) => {
      project();
      p.add('ST-01');
      p.work('ST-01', 'app.txt', 'changed\n');
      const sha = p.work('ST-01', 'deep/new.txt');
      p.ok('subtask', 'set', 'TASK-0001', 'ST-01', 'in progress', '--yes');
      p.git('add', p.ticketFile);
      const ticket = readFileSync(p.ticketFile, 'utf-8');
      const staged = p.git('diff', '--cached', '--', p.ticketFile);
      const before = commits();
      const args = ['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha, '--yes'];
      expect(p.crash(when, step, ...args).signal).toBe('SIGKILL');
      expect(readFileSync(p.ticketFile, 'utf-8')).toBe(ticket);

      expect(p.merge('ST-01', sha)).toMatchObject({ code: 0, stderr: '' });
      expectMerged('ST-01', ['app.txt', 'deep/new.txt'], before);
      expect(p.git('diff', '--cached')).toBe(staged);
      expect(p.git('diff')).toBe('');
      expect(readFileSync(p.ticketFile, 'utf-8')).toBe(ticket);
    },
  );

  it('keeps what a human wrote after a merge was killed', () => {
    project();
    p.add('ST-01');
    p.work('ST-01', 'app.txt', 'changed\n');
    const sha = p.work('ST-01');
    const args = ['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha];
    p.crash('after', 'read-tree -m -u', ...args, '--yes');
    expect(p.kodi(...args).stderr).toContain('the last merge was interrupted');
    writeFileSync(join(p.root, 'app.txt'), 'by hand\n');
    expect(p.merge('ST-01', sha).stderr).toBe('slice/task-0001 has uncommitted changes: app.txt\n');
    expect(p.read('app.txt')).toBe('by hand\n');
    expect(p.git('status', '--porcelain')).toBe('M app.txt');
    p.git('checkout', '-q', 'app.txt');
    expect(p.merge('ST-01', sha).code).toBe(0);
  });

  it('is taken over by one of the merges that find it, and by that one only', () => {
    project();
    p.add('ST-01');
    p.work('ST-01', 'app.txt', 'changed\n');
    const sha = p.work('ST-01');
    const before = commits();
    const args = ['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha, '--yes'];
    expect(p.crash('after', 'read-tree -m -u', ...args).signal).toBe('SIGKILL');
    for (const stderr of p.together(args, args, args, args)) {
      expect(['', 'another merge runs in this checkout: wait for it to end\n']).toContain(stderr);
    }
    expectMerged('ST-01', ['ST-01.txt', 'app.txt'], before);
    expect(p.git('status', '--porcelain')).toBe('');
  });

  it('finishes a worktree whose removal stopped halfway, and brings no work back', () => {
    project();
    const at = p.add('ST-01');
    p.work('ST-01', 'a.txt');
    const sha = p.work('ST-01', 'b.txt');
    const before = commits();
    p.crash(
      ...(['before', 'worktree remove'] as const),
      ...['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', sha, '--yes'],
    );
    for (const gone of ['a.txt', '.git']) unlinkSync(join(at, gone));
    expect(p.list()).toMatchObject([{ state: 'merged', uncommitted: true }]);
    expect(p.merge('ST-01', sha)).toMatchObject({ code: 0, stderr: '' });
    expectMerged('ST-01', ['a.txt', 'b.txt'], before);
  });

  it.each([
    ['before', 'worktree add'],
    ['after', 'worktree add'],
  ] as const)('an add killed %s "%s" ends the same when it runs again', (when, step) => {
    project();
    const args = ['worktree', 'add', 'TASK-0001', 'ST-01', '--yes'];
    expect(p.crash(when, step, ...args).signal).toBe('SIGKILL');
    const at = p.add('ST-01');
    expect(p.list()).toMatchObject([{ state: 'open', uncommitted: false }]);
    expect(isLink(join(at, '.env'))).toBe(true);
  });

  it('completes a worktree that git was still writing', () => {
    project();
    const at = p.add('ST-01');
    const gitDir = p.gitIn(at, 'rev-parse', '--absolute-git-dir').trim();
    for (const gone of ['kodi-prepared', 'index']) unlinkSync(join(gitDir, gone));
    writeFileSync(join(gitDir, 'locked'), 'initializing');
    unlinkSync(join(at, 'app.txt'));
    p.add('ST-01');
    expect(statusOf(at)).toBe('');
    expect(p.list()).toMatchObject([{ state: 'open', uncommitted: false }]);
  });

  it.each([
    ['before', 'worktree remove'],
    ['after', 'worktree remove'],
    ['before', 'update-ref -d'],
  ] as const)('a remove killed %s "%s" ends the same when it runs again', (when, step) => {
    project();
    p.add('ST-01');
    p.work('ST-01');
    const args = ['worktree', 'remove', 'TASK-0001', 'ST-01', '--discard', '--yes'];
    expect(p.crash(when, step, ...args).signal).toBe('SIGKILL');
    expect(p.kodi(...args).code).toBe(0);
    expect(p.list()).toEqual([]);
    expect(p.kodi(...args).stdout).toBe('ST-01 has no worktree and no temporary branch\n');
  });
});

describe('resuming and removing', { timeout: 60_000 }, () => {
  it('reuses a worktree with its work, and restores a folder that is gone', () => {
    project({ config: 'worktreeCommands: [echo ran >> ran.log]\n' });
    p.write(join(p.top, '.git', 'info', 'exclude'), 'ran.log\n');
    const at = p.add('ST-01');
    const sha = p.work('ST-01');
    writeFileSync(join(at, 'half.txt'), 'half\n');
    p.add('ST-01');
    expect(readFileSync(join(at, 'half.txt'), 'utf-8')).toBe('half\n');
    expect(readFileSync(join(at, 'ran.log'), 'utf-8')).toBe('ran\n');
    expect(p.list()).toMatchObject([{ state: 'open', uncommitted: true, tip: sha }]);

    rmSync(at, { recursive: true });
    expect(p.list()).toEqual([
      { ref: 'ST-01', state: 'detached', branch: p.branchOf('ST-01'), tip: sha },
    ]);
    p.add('ST-01');
    expect(readFileSync(join(at, 'ST-01.txt'), 'utf-8')).toBe('ST-01\n');
    expect(existsSync(join(at, 'ran.log'))).toBe(true);
    expect(p.list()).toMatchObject([{ state: 'open', uncommitted: false, tip: sha }]);
  });

  it('merges approved work whose folder is gone', () => {
    project();
    const at = p.add('ST-01');
    const sha = p.work('ST-01');
    rmSync(at, { recursive: true });
    const before = commits();
    expect(p.merge('ST-01', sha).code).toBe(0);
    expectMerged('ST-01', ['ST-01.txt'], before);
  });

  it('removes what holds no work, and keeps what does unless told to discard it', () => {
    project({ config: 'worktreeLinks: [.env, shared]\n' });
    p.write(join(p.root, 'shared', 'a'), 'kept\n');
    p.write(join(p.top, '.git', 'info', 'exclude'), '/shared/\n');
    const remove = (...more: string[]) =>
      p.kodi('worktree', 'remove', 'TASK-0001', 'ST-01', '--yes', ...more);
    const held =
      'ST-01 has work that is not on slice/task-0001: merge it, or pass --discard to lose it\n';

    let at = p.add('ST-01');
    expect(statusOf(at)).toBe('?? shared');
    expect(remove()).toMatchObject({
      code: 0,
      stdout: `removed: ${p.pathOf('ST-01')}, ${p.branchOf('ST-01')}\n`,
    });
    expect(p.list()).toEqual([]);

    at = p.add('ST-01');
    writeFileSync(join(at, 'new.txt'), 'x\n');
    expect(remove()).toMatchObject({ code: 1, stderr: held });
    unlinkSync(join(at, 'new.txt'));
    p.gitIn(at, 'rm', '-q', 'app.txt');
    expect(remove()).toMatchObject({ code: 1, stderr: held });
    p.gitIn(at, 'commit', '-q', '-m', 'drop it');
    expect(remove()).toMatchObject({ code: 1, stderr: held });
    rmSync(at, { recursive: true });
    expect(remove()).toMatchObject({ code: 1, stderr: held });
    p.add('ST-01');
    expect(remove('--discard').code).toBe(0);
    expect(p.git('branch', '--list', 'subtask/*')).toBe('');
    // What the links point to stays.
    expect([p.read('shared/a'), p.read('.env')]).toEqual(['kept\n', 'SECRET=1\n']);
  });

  it('keeps a moved worktree where it is', () => {
    project();
    p.add('ST-01');
    const to = join(p.base, 'elsewhere');
    p.git('worktree', 'move', p.pathOf('ST-01'), to);
    expect(JSON.parse(p.ok('worktree', 'add', 'TASK-0001', 'ST-01', '--yes', '--json')).path).toBe(
      to,
    );
  });

  it('never takes a folder that lost its .git file for the checkout around it', () => {
    project();
    const at = p.add('ST-01');
    renameSync(join(at, '.git'), join(at, 'was-git'));
    expect(p.kodi('worktree', 'add', 'TASK-0001', 'ST-01', '--yes').stderr).toContain(
      'exists and is not the worktree of ST-01',
    );
    expect(p.kodi('worktree', 'remove', 'TASK-0001', 'ST-01', '--yes').code).toBe(1);
    expect(existsSync(at)).toBe(true);
    expect(p.git('status', '--porcelain')).toBe('');
  });
});

describe('inside the worktree of a sub task', { timeout: 60_000 }, () => {
  it('refuses every command that writes the ticket, and answers the ones that read', () => {
    project();
    const at = p.add('ST-01');
    mkdirSync(join(at, 'deep'));
    writeFileSync(join(at, 'draft.json'), '{}');
    const message =
      'this is a sub task worktree: only the session writes the ticket, ' +
      'in the checkout of slice/task-0001\n';
    const writes = [
      ['create', '-f', 'draft.json', '--hld', 'HLD-0001'],
      ['set-status', 'TASK-0001', 'Pending'],
      ['start', 'TASK-0001'],
      ['delete', 'TASK-0001'],
      ['amend', 'TASK-0001', '-f', 'draft.json'],
      ['link-pr', 'TASK-0001', '1'],
      ['deps', 'TASK-0001', '--add', 'TASK-0002'],
      ['hand-off', 'TASK-0001'],
      ['subtask', 'add', 'TASK-0001', 'More'],
      ['subtask', 'set', 'TASK-0001', 'ST-01', 'done'],
      ['worktree', 'add', 'TASK-0001', 'ST-02'],
      ['worktree', 'merge', 'TASK-0001', 'ST-01', '--commit', 'abcdef0'],
      ['worktree', 'remove', 'TASK-0001', 'ST-01'],
    ];
    const before = p.gitIn(at, 'status', '--porcelain');
    for (const args of writes) {
      for (const more of [[], ['--yes']]) {
        const r = p.kodiIn(join(at, 'deep'), [...args, ...more]);
        expect(r, args.join(' ')).toMatchObject({ code: 1, stdout: '', stderr: message });
      }
    }
    // A judge that looks at one commit is still in the worktree.
    p.gitIn(at, 'switch', '-q', '--detach');
    expect(p.kodiIn(at, ['hand-off', 'TASK-0001']).stderr).toBe(message);
    p.gitIn(at, 'switch', '-q', p.branchOf('ST-01'));
    expect(p.gitIn(at, 'status', '--porcelain')).toBe(before);
    for (const args of [
      ['get', 'TASK-0001'],
      ['deps', 'TASK-0001'],
      ['subtask', 'list-ready', 'TASK-0001'],
    ]) {
      expect(p.kodiIn(at, args).code, args.join(' ')).toBe(0);
    }
    expect(p.list(at)).toMatchObject([{ ref: 'ST-01', path: p.pathOf('ST-01') }]);
  });
});
