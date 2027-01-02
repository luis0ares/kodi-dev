import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Command } from 'commander';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerGateCommand } from '../src/commands/gate.js';
import {
  changedFiles,
  commandSegments,
  diffBase,
  globToRegExp,
  loadGateConfig,
  planChecks,
  renderResults,
  runChecks,
  truncate,
} from '../src/gate.js';
import { buildCli, type BuiltCli } from './helpers/built-cli.js';
import { GATE_CLAUDE_MD, gitRepo } from './helpers/git-repo.js';

describe('kodi-gate block', () => {
  let dir: string;
  beforeEach(() => {
    dir = gitRepo();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('reads full, heavy, scoped and format from CLAUDE.md', () => {
    const cfg = loadGateConfig(dir)!;
    expect(cfg.full).toBe('make ci');
    expect(cfg.heavy).toEqual(['make gate-backend']);
    expect(cfg.scoped.map((c) => c.name)).toEqual(['backend', 'types']);
    expect(cfg.format).toHaveLength(1);
  });

  it('is undefined when CLAUDE.md has no block', () => {
    writeFileSync(join(dir, 'CLAUDE.md'), '# no gate here\n');
    expect(loadGateConfig(dir)).toBeUndefined();
  });

  it('refuses an invalid block with the field that is wrong', () => {
    writeFileSync(
      join(dir, 'CLAUDE.md'),
      '```kodi-gate\nscoped:\n  - paths: []\n    run: x\n```\n',
    );
    expect(() => loadGateConfig(dir)).toThrow(/scoped\.0\.paths/);
  });

  it('lists committed, uncommitted and untracked changes, never deleted ones', () => {
    execFileSync('git', ['-C', dir, 'switch', '-q', '-c', 'slice/kodi-1']);
    mkdirSync(join(dir, 'backend'));
    writeFileSync(join(dir, 'backend', 'a.py'), 'x = 1\n');
    execFileSync('git', ['-C', dir, 'add', '.']);
    execFileSync('git', ['-C', dir, 'commit', '-q', '-m', 'a']);
    writeFileSync(join(dir, 'CLAUDE.md'), GATE_CLAUDE_MD + '\nmore\n');
    writeFileSync(join(dir, 'backend', 'b.py'), 'y = 2\n');
    expect(changedFiles(dir, 'main')).toEqual(['CLAUDE.md', 'backend/a.py', 'backend/b.py']);
  });

  it('is empty when nothing changed', () => {
    expect(changedFiles(dir, 'main')).toEqual([]);
  });
});

describe('what a sub task worktree is measured against', () => {
  let dir: string;
  let at: string;
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, ...args], { stdio: 'pipe' });
  const commit = (cwd: string, name: string) => {
    writeFileSync(join(cwd, name), `${name}\n`);
    git(cwd, 'add', name);
    git(cwd, 'commit', '-q', '-m', name);
  };
  beforeEach(() => {
    dir = gitRepo();
    at = join(dir, 'wt', 'subtask-task-0001-st-02');
    git(dir, 'switch', '-q', '-c', 'slice/task-0001');
    commit(dir, 'merged-before.txt');
    git(dir, 'worktree', 'add', '-q', '-b', 'subtask/task-0001-st-02', at);
    commit(at, 'mine.txt');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('is the ticket branch, so what was merged is not checked again', () => {
    expect(diffBase(at)).toBe('slice/task-0001');
    expect(changedFiles(at, diffBase(at))).toEqual(['mine.txt']);
    commit(dir, 'merged-later.txt');
    git(at, 'merge', '-q', '--no-edit', 'slice/task-0001');
    expect(changedFiles(at, diffBase(at))).toEqual(['mine.txt']);
    git(at, 'switch', '-q', '--detach');
    expect(diffBase(at)).toBe('slice/task-0001');
  });

  it('leaves out what is linked into the worktree', () => {
    symlinkSync(join(dir, 'CLAUDE.md'), join(at, 'linked.md'));
    symlinkSync('mine.txt', join(at, 'own-link.txt'));
    expect(changedFiles(at, diffBase(at))).toEqual(['mine.txt', 'own-link.txt']);
  });

  it('is as before everywhere else', () => {
    expect(diffBase(dir)).toBe('main');
    git(dir, 'worktree', 'add', '-q', '-b', 'slice/task-0002', join(dir, 'wt', 'other'));
    expect(diffBase(join(dir, 'wt', 'other'))).toBe('main');
    // The temporary branch in the main checkout is not a sub task worktree.
    git(dir, 'worktree', 'remove', at);
    git(dir, 'switch', '-q', 'subtask/task-0001-st-02');
    expect(diffBase(dir)).toBe('main');
  });

  it('refuses when the ticket branch is gone', async () => {
    git(dir, 'switch', '-q', 'main');
    git(dir, 'branch', '-q', '-D', 'slice/task-0001');
    const cwd = process.cwd();
    process.chdir(at);
    try {
      const program = new Command().exitOverride();
      registerGateCommand(program);
      await expect(program.parseAsync(['node', 'kodi', 'gate', '--scoped'])).rejects.toThrow(
        'slice/task-0001 does not exist: nothing to measure subtask/task-0001-st-02 against',
      );
    } finally {
      process.chdir(cwd);
    }
  });
});

describe('the one queue of a repository', { timeout: 30_000 }, () => {
  let built: BuiltCli;
  let dir: string;
  let other: string;
  let running: ChildProcess[] = [];
  const log = () => join(dir, '.git', 'log');
  const logged = () => (existsSync(log()) ? readFileSync(log(), 'utf-8').split('\n') : []);
  const lock = () => join(dir, '.git', 'kodi-gate.lock');

  /** A scoped check in its own process: it logs its start, waits for `<name>.go`, then logs its end. */
  function check(cwd: string, name: string) {
    const child = spawn(process.execPath, [built.cli, 'gate', '--scoped', 'CLAUDE.md'], {
      cwd,
      env: { ...process.env, LOG: log(), NAME: name, KODI_NO_AUTO_UPDATE: '1' },
      stdio: 'ignore',
      // Its own process group, so that what it started can be stopped with it.
      detached: true,
    });
    running.push(child);
    const code = new Promise<number | null>((resolve) => child.on('exit', resolve));
    return { child, code };
  }
  const go = (name: string) => writeFileSync(`${log()}.${name}.go`, '');
  const started = (name: string) =>
    vi.waitFor(() => expect(logged()).toContain(`${name} starts`), { timeout: 10_000 });

  beforeAll(async () => {
    built = await buildCli();
  }, 60_000);
  afterAll(() => built?.clean());
  beforeEach(() => {
    // Gives up when the folder is gone, or after some 20 seconds, whoever is left to stop it.
    const wait =
      'n=0; until [ -e "$LOG.$NAME.go" ]; do n=$((n+1)); ' +
      '[ -d "$(dirname "$LOG")" ] && [ $n -lt 400 ] || exit 1; sleep 0.05; done';
    const run = `echo "$NAME starts" >> "$LOG"; ${wait}; echo "$NAME ends" >> "$LOG"`;
    dir = gitRepo(
      `# P\n\n\`\`\`kodi-gate\nscoped:\n  - paths: ['*.md']\n    run: '${run}'\n\`\`\`\n`,
    );
    other = join(dir, 'wt');
    execFileSync('git', ['-C', dir, 'worktree', 'add', '-q', '-b', 'other', other]);
  });
  afterEach(() => {
    for (const { pid } of running) {
      try {
        if (pid) process.kill(-pid, 'SIGKILL');
      } catch {
        // The whole group had ended.
      }
    }
    running = [];
    rmSync(dir, { recursive: true, force: true });
  });

  it('holds the check of one worktree until the check of another ends', async () => {
    const first = check(dir, 'first');
    await started('first');
    go('second');
    const second = check(other, 'second');
    try {
      // Long enough for the second to start and look at the lock more than once.
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect(second.child.exitCode).toBeNull();
      expect(logged().filter(Boolean)).toEqual(['first starts']);
      expect(readFileSync(lock(), 'utf-8')).toBe(String(first.child.pid));
    } finally {
      go('first');
    }
    expect(await Promise.all([first.code, second.code])).toEqual([0, 0]);
    expect(logged().filter(Boolean)).toEqual([
      'first starts',
      'first ends',
      'second starts',
      'second ends',
    ]);
    expect(existsSync(lock())).toBe(false);
  });

  it('goes on after a check whose process died', async () => {
    const first = check(dir, 'first');
    await started('first');
    first.child.kill('SIGKILL');
    await first.code;
    expect(existsSync(lock())).toBe(true);
    go('first');
    go('second');
    expect(await check(other, 'second').code).toBe(0);
    expect(logged()).toContain('second ends');
    expect(existsSync(lock())).toBe(false);
  });
});

describe('scoped checks', () => {
  const cfg = {
    scoped: [
      { name: 'backend', paths: ['backend/**/*.py'], cwd: 'backend', run: 'ruff {files}' },
      { name: 'tests', paths: ['backend/**/*.py'], cwd: 'backend', run: 'pytest {tests}' },
      { name: 'types', paths: ['frontend/**/*.{ts,tsx}'], run: 'tsc --noEmit' },
    ],
  };

  it('runs only the checks whose paths changed, with files relative to cwd', () => {
    const planned = planChecks(cfg.scoped, ['backend/app/x.py', 'README.md'], '/repo');
    expect(planned.map((p) => p.name)).toEqual(['backend']);
    expect(planned[0].command).toBe('ruff app/x.py');
    expect(planned[0].cwd).toBe('/repo/backend');
  });

  it('fills {tests} with the changed test files only, and skips a check with none', () => {
    const planned = planChecks(
      cfg.scoped,
      ['backend/app/x.py', 'backend/tests/test_x.py', 'frontend/src/a.tsx'],
      '/repo',
    );
    expect(planned.map((p) => [p.name, p.command])).toEqual([
      ['backend', 'ruff app/x.py tests/test_x.py'],
      ['tests', 'pytest tests/test_x.py'],
      ['types', 'tsc --noEmit'],
    ]);
  });

  it('runs checks in order and reports the tail of each failure', () => {
    const planned = planChecks(cfg.scoped, ['frontend/a.ts', 'backend/a.py'], '/repo');
    const results = runChecks('/nonexistent', planned, (command) =>
      command.startsWith('tsc')
        ? { code: 2, output: 'src/a.ts(1,1): error TS2322' }
        : { code: 0, output: '' },
    );
    expect(results.map((r) => r.code)).toEqual([0, 2]);
    const text = renderResults(results);
    expect(text).toContain('ok    backend');
    expect(text).toContain('FAIL  types');
    expect(text).toContain('error TS2322');
  });

  it('keeps the last lines of long output', () => {
    const long = Array.from({ length: 100 }, (_, i) => `line ${i}`).join('\n');
    const t = truncate(long, 10);
    expect(t.split('\n')).toHaveLength(11);
    expect(t).toMatch(/^… 90 lines cut/);
    expect(t).toMatch(/line 99$/);
  });
});

describe('globs', () => {
  it.each([
    ['backend/**/*.py', 'backend/a.py', true],
    ['backend/**/*.py', 'backend/x/y/a.py', true],
    ['backend/**/*.py', 'frontend/a.py', false],
    ['*.md', 'docs/deep/a.md', true],
    ['src/*.ts', 'src/a/b.ts', false],
    ['frontend/**/*.{ts,tsx}', 'frontend/a/b.tsx', true],
  ])('%s against %s is %s', (glob, path, hit) => {
    expect(globToRegExp(glob).test(path)).toBe(hit);
  });
});

describe('shell commands', () => {
  it('splits on shell separators', () => {
    expect(commandSegments('a && b; c | d')).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('kodi gate --full', () => {
  let dir: string;
  let cwd: string;
  beforeEach(() => {
    cwd = process.cwd();
    dir = gitRepo('# Project\n\n```kodi-gate\nfull: echo ran > full.txt\n```\n');
    process.chdir(dir);
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.chdir(cwd);
    process.exitCode = 0;
    rmSync(dir, { recursive: true, force: true });
  });

  const gate = (...args: string[]) => {
    const program = new Command().exitOverride();
    registerGateCommand(program);
    return program.parseAsync(['node', 'kodi', 'gate', ...args]);
  };

  it('runs the full gate for whoever asks by hand: no confirmation, no reserved ticket', async () => {
    await gate('--full');
    expect(execFileSync('cat', [join(dir, 'full.txt')], { encoding: 'utf-8' })).toBe('ran\n');
  });

  it('no longer takes --confirm', async () => {
    await expect(gate('--full', '--confirm')).rejects.toThrow(/unknown option/);
  });
});
