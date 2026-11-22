import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatFile,
  guardAdr,
  guardGate,
  guardPush,
  isAccepted,
  parsePushes,
  stopGate,
} from '../src/hooks.js';
import { gitRepo } from './helpers/git-repo.js';

let dir: string;
const git = (...args: string[]) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });

beforeEach(() => {
  dir = gitRepo();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('stop-gate', () => {
  const red = () => ({ code: 1, output: 'src/a.ts(1,1): error TS2322: nope' });
  const green = () => ({ code: 0, output: '' });

  it('exits 0 at once when there is no diff, without running anything', () => {
    let ran = false;
    const res = stopGate({ cwd: dir }, { run: () => ((ran = true), green()) });
    expect(res.code).toBe(0);
    expect(ran).toBe(false);
  });

  it('turns a red scoped check into a continued turn, with the failing output', () => {
    mkdirSync(join(dir, 'frontend'));
    writeFileSync(join(dir, 'frontend', 'a.ts'), 'const x: number = "s";\n');
    const res = stopGate({ cwd: dir }, { run: red });
    expect(res.code).toBe(2);
    expect(res.stderr).toContain('FAIL  types');
    expect(res.stderr).toContain('TS2322');
  });

  it('runs only the checks whose paths changed', () => {
    mkdirSync(join(dir, 'frontend'));
    writeFileSync(join(dir, 'frontend', 'a.ts'), 'x\n');
    const commands: string[] = [];
    stopGate({ cwd: dir }, { run: (c) => (commands.push(c), green()) });
    expect(commands).toEqual(['tsc --noEmit']);
  });

  it('lets a turn stop when nothing changed since the red it already reported', () => {
    mkdirSync(join(dir, 'frontend'));
    writeFileSync(join(dir, 'frontend', 'a.ts'), 'x\n');
    expect(stopGate({ cwd: dir }, { run: red }).code).toBe(2);
    expect(stopGate({ cwd: dir, stop_hook_active: true }, { run: red }).code).toBe(0);
    writeFileSync(join(dir, 'frontend', 'a.ts'), 'y\n');
    expect(stopGate({ cwd: dir, stop_hook_active: true }, { run: red }).code).toBe(2);
  });

  it('exits 0 when green', () => {
    mkdirSync(join(dir, 'frontend'));
    writeFileSync(join(dir, 'frontend', 'a.ts'), 'x\n');
    expect(stopGate({ cwd: dir }, { run: green }).code).toBe(0);
  });

  it('never runs the full gate', () => {
    mkdirSync(join(dir, 'backend'));
    writeFileSync(join(dir, 'backend', 'a.py'), 'x\n');
    const commands: string[] = [];
    stopGate({ cwd: dir }, { run: (c) => (commands.push(c), green()) });
    expect(commands.some((c) => c.includes('make ci'))).toBe(false);
  });
});

describe('guard-gate', () => {
  const bash = (command: string) => ({ cwd: dir, tool_input: { command } });

  it('refuses the full gate and a heavy command', () => {
    expect(guardGate(bash('make ci'), { env: {} }).code).toBe(2);
    expect(guardGate(bash('cd backend && make gate-backend'), { env: {} }).code).toBe(2);
  });

  it('lets the closing ticket run it with KODI_FULL_GATE set', () => {
    expect(guardGate(bash('make ci'), { env: { KODI_FULL_GATE: '1' } }).code).toBe(0);
    expect(guardGate(bash('KODI_FULL_GATE=1 make ci'), { env: {} }).code).toBe(0);
  });

  it('lets everything else through', () => {
    expect(guardGate(bash('pytest -q tests/test_a.py'), { env: {} }).code).toBe(0);
    expect(guardGate(bash('kodi gate --scoped'), { env: {} }).code).toBe(0);
  });
});

describe('guard-push', () => {
  const bash = (command: string) => ({ cwd: dir, tool_input: { command } });

  it('parses the branch and the force of each push', () => {
    expect(parsePushes('git push --force-with-lease -u origin slice/kodi-12')).toEqual([
      { dir: undefined, force: true, branches: ['slice/kodi-12'] },
    ]);
    expect(parsePushes('git -C wt push origin +main')).toEqual([
      { dir: 'wt', force: true, branches: ['main'] },
    ]);
    expect(parsePushes('git push origin HEAD:refs/heads/x')[0].force).toBe(false);
  });

  it('refuses a forced push to an integration branch', () => {
    expect(guardPush(bash('git push --force origin main')).code).toBe(2);
    expect(guardPush(bash('git push origin +develop')).code).toBe(2);
  });

  it('refuses a forced push of the current branch when it is not a kodi branch', () => {
    expect(guardPush(bash('git push -f')).code).toBe(2);
  });

  it('allows a forced push to a slice branch, and any plain push', () => {
    expect(guardPush(bash('git push --force-with-lease origin slice/kodi-7')).code).toBe(0);
    expect(guardPush(bash('git push origin main')).code).toBe(0);
  });

  it("allows a running autopilot run's branch, and only while it runs", () => {
    git('branch', 'proposal-links');
    const wt = join(dir, '.claude', 'worktrees', 'proposal-links');
    git('worktree', 'add', '-q', wt, 'proposal-links');
    mkdirSync(join(wt, 'docs', 'autopilot'), { recursive: true });
    const report = join(wt, 'docs', 'autopilot', '0001-1-2-proposal-links.md');
    writeFileSync(report, '---\nstatus: running\nbranch: proposal-links\n---\n');
    const cmd = bash(`git -C ${wt} push --force-with-lease origin proposal-links`);
    expect(guardPush(cmd).code).toBe(0);
    writeFileSync(report, '---\nstatus: finished\nbranch: proposal-links\n---\n');
    expect(guardPush(cmd).code).toBe(2);
  });
});

describe('guard-adr', () => {
  const edit = (file_path: string) => ({ cwd: dir, tool_input: { file_path } });

  beforeEach(() => {
    mkdirSync(join(dir, 'docs', 'adr'), { recursive: true });
    writeFileSync(
      join(dir, 'docs', 'adr', '0001-a.md'),
      '# ADR 0001\n\n**Status:** Accepted · **Date:** 2026-01-01\n',
    );
    writeFileSync(
      join(dir, 'docs', 'adr', '0002-b.md'),
      '---\nstatus: Proposed\n---\n# ADR 0002\n',
    );
  });

  it('refuses an edit to an Accepted ADR', () => {
    const res = guardAdr(edit(join(dir, 'docs', 'adr', '0001-a.md')));
    expect(res.code).toBe(2);
    expect(res.stderr).toContain('docs/adr/0001-a.md');
  });

  it('allows a Proposed ADR, a new ADR and any other file', () => {
    expect(guardAdr(edit(join(dir, 'docs', 'adr', '0002-b.md'))).code).toBe(0);
    expect(guardAdr(edit(join(dir, 'docs', 'adr', '0003-new.md'))).code).toBe(0);
    expect(guardAdr(edit(join(dir, 'CLAUDE.md'))).code).toBe(0);
  });

  it.each([
    ['---\nstatus: Accepted\n---\n', true],
    ['**Status:** Accepted · **Date:** x', true],
    ['Status: accepted', true],
    ['**Status:** Proposed', false],
    ['# Accepted decisions\n', false],
  ])('reads %j as accepted: %s', (text, accepted) => {
    expect(isAccepted(text)).toBe(accepted);
  });
});

describe('format', () => {
  it('runs the formatter CLAUDE.md declares for the edited file, and never blocks', () => {
    writeFileSync(join(dir, 'notes.md'), 'x\n');
    const commands: string[] = [];
    const res = formatFile(
      { cwd: dir, tool_input: { file_path: join(dir, 'notes.md') } },
      { run: (c) => (commands.push(c), { code: 1, output: 'boom' }) },
    );
    expect(commands).toEqual(['prettier --write notes.md']);
    expect(res.code).toBe(0);
  });

  it('runs nothing for a file no formatter claims', () => {
    writeFileSync(join(dir, 'a.py'), 'x\n');
    const commands: string[] = [];
    formatFile(
      { cwd: dir, tool_input: { file_path: join(dir, 'a.py') } },
      { run: (c) => (commands.push(c), { code: 0, output: '' }) },
    );
    expect(commands).toEqual([]);
  });
});
