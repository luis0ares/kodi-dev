import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatFile,
  guardAdr,
  guardPush,
  isApproved,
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

describe('guard-push', () => {
  const bash = (command: string) => ({ cwd: dir, tool_input: { command } });

  it('parses the branch and the force of each push', () => {
    expect(parsePushes('git push --force-with-lease -u origin slice/task-0012')).toEqual([
      { dir: undefined, force: true, branches: ['slice/task-0012'] },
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

  it('refuses a forced push of the current branch when it is not a slice branch', () => {
    expect(guardPush(bash('git push -f')).code).toBe(2);
  });

  it('allows a forced push to a slice branch, and any plain push', () => {
    expect(guardPush(bash('git push --force-with-lease origin slice/task-0007')).code).toBe(0);
    expect(guardPush(bash('git push origin main')).code).toBe(0);
  });

  it('allows no other branch a forced push, whatever runs on it', () => {
    git('branch', 'proposal-links');
    expect(guardPush(bash('git push --force-with-lease origin proposal-links')).code).toBe(2);
  });
});

describe('guard-adr', () => {
  const edit = (file_path: string) => ({ cwd: dir, tool_input: { file_path } });
  const adrs = () => join(dir, 'docs', 'hld', '0001-billing', 'adrs');
  const adr = (status: string) => `---\nid: ADR-0001\nstatus: ${status}\n---\n\n# Ledger\n`;

  beforeEach(() => {
    mkdirSync(adrs(), { recursive: true });
    writeFileSync(join(adrs(), 'adr-0001-ledger.md'), adr('approved'));
    writeFileSync(join(adrs(), 'adr-0002-queue.md'), adr('review'));
  });

  it('refuses an edit to an approved ADR, and says how a decision changes', () => {
    const res = guardAdr(edit(join(adrs(), 'adr-0001-ledger.md')));
    expect(res.code).toBe(2);
    expect(res.stderr).toContain(
      'docs/hld/0001-billing/adrs/adr-0001-ledger.md is an approved ADR',
    );
    expect(res.stderr).toContain('kodi spec supersede');
    expect(guardAdr({ cwd: adrs(), tool_input: { file_path: 'adr-0001-ledger.md' } }).code).toBe(2);
  });

  it('allows an ADR not yet approved, a new ADR and any other file', () => {
    expect(guardAdr(edit(join(adrs(), 'adr-0002-queue.md'))).code).toBe(0);
    expect(guardAdr(edit(join(adrs(), 'adr-0003-new.md'))).code).toBe(0);
    expect(guardAdr(edit(join(dir, 'CLAUDE.md'))).code).toBe(0);
  });

  it('guards ADRs only: an approved PRD or HLD beside them is not its business', () => {
    const folder = join(dir, 'docs', 'hld', '0001-billing');
    mkdirSync(join(folder, 'prds'));
    writeFileSync(join(folder, 'prds', 'prd-0001-invoices.md'), adr('approved'));
    writeFileSync(join(folder, 'hld-0001-billing.md'), adr('approved'));
    expect(guardAdr(edit(join(folder, 'prds', 'prd-0001-invoices.md'))).code).toBe(0);
    expect(guardAdr(edit(join(folder, 'hld-0001-billing.md'))).code).toBe(0);
  });

  it('follows the hld folder the config names', () => {
    mkdirSync(join(dir, '.claude'), { recursive: true });
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\npaths:\n  hld: specs\n');
    mkdirSync(join(dir, 'specs', '0001-billing', 'adrs'), { recursive: true });
    const moved = join(dir, 'specs', '0001-billing', 'adrs', 'adr-0001-ledger.md');
    writeFileSync(moved, adr('approved'));
    expect(guardAdr(edit(moved)).code).toBe(2);
    expect(guardAdr(edit(join(adrs(), 'adr-0001-ledger.md'))).code).toBe(0);
  });

  it.each([
    ['---\nstatus: approved\n---\n', true],
    ['---\nid: ADR-0001\nstatus: approved\nauthor: A <a@b.co>\n---\n# T\n', true],
    ['---\nstatus: review\n---\n', false],
    ['---\nstatus: deprecated\n---\n', false],
    ['# T\n\nstatus: approved\n', false],
    ['---\nname: x\n---\n\nstatus: approved\n', false],
  ])('reads %j as approved: %s', (text, approved) => {
    expect(isApproved(text)).toBe(approved);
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
