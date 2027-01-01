import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  approvalStoreDir,
  checkApproval,
  contentFingerprint,
  newToken,
  writeToken,
} from '../src/approval.js';
import {
  approvalHook,
  formatFile,
  guardAdr,
  guardApproval,
  guardPush,
  parsePushes,
  statusIn,
  stopGate,
  type HookInput,
} from '../src/hooks.js';
import { approvalProject, documentText } from './helpers/approval-project.js';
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

  it.each(['approved', 'amended'])('refuses an edit to an ADR that is %s, and says how', (is) => {
    writeFileSync(join(adrs(), 'adr-0001-ledger.md'), adr(is));
    const res = guardAdr(edit(join(adrs(), 'adr-0001-ledger.md')));
    expect(res.code).toBe(2);
    expect(res.stderr).toContain(
      `docs/hld/0001-billing/adrs/adr-0001-ledger.md is an ADR in force (${is})`,
    );
    expect(res.stderr).toContain('kodi spec amend');
    expect(res.stderr).toContain('kodi spec supersede');
    expect(guardAdr({ cwd: adrs(), tool_input: { file_path: 'adr-0001-ledger.md' } }).code).toBe(2);
  });

  it('allows an ADR not in force, a new ADR and any other file', () => {
    for (const is of ['superseded', 'deprecated']) {
      writeFileSync(join(adrs(), 'adr-0004-old.md'), adr(is));
      expect(guardAdr(edit(join(adrs(), 'adr-0004-old.md'))).code).toBe(0);
    }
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
    ['---\nstatus: approved\n---\n', 'approved'],
    ['---\nid: ADR-0001\nstatus: amended\nauthor: A <a@b.co>\n---\n# T\n', 'amended'],
    ['---\r\nstatus: review\r\n---\r\n', 'review'],
    ['---\nstatus:\nauthor: A\n---\n', ''],
    ['# T\n\nstatus: approved\n', ''],
    ['---\nname: x\n---\n\nstatus: approved\n', ''],
  ])('reads the status of %j as %j', (text, status) => {
    expect(statusIn(text)).toBe(status);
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

/** A recorded AskUserQuestion payload, read fresh so a test may change its copy. */
function payload(name: 'pre-tool-use' | 'pre-tool-use-prefilled' | 'post-tool-use'): any {
  const url = new URL(`./fixtures/ask-user-question/${name}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf-8'));
}

const APPROVAL_TEXT = () => payload('post-tool-use').tool_input.questions[0].question as string;

describe('recorded AskUserQuestion payload', () => {
  const question = ['header', 'multiSelect', 'options', 'question'];
  const top = ['cwd', 'hook_event_name', 'session_id', 'tool_input', 'tool_name', 'tool_use_id'];

  it('keeps the shape the approval hooks read', () => {
    const post = payload('post-tool-use');
    expect(Object.keys(post).sort()).toEqual([...top, 'tool_response', 'transcript_path'].sort());
    expect(post).toMatchObject({ hook_event_name: 'PostToolUse', tool_name: 'AskUserQuestion' });
    expect(Object.keys(post.tool_input).sort()).toEqual(['annotations', 'answers', 'questions']);
    expect(Object.keys(post.tool_response).sort()).toEqual(['annotations', 'answers', 'questions']);
    expect(Object.keys(post.tool_response.questions[0]).sort()).toEqual(question);
    expect(Object.keys(post.tool_response.questions[0].options[0]).sort()).toEqual([
      'description',
      'label',
    ]);
    expect(post.tool_response.answers).toEqual({ [APPROVAL_TEXT()]: 'Approve' });
  });

  it('carries no answers before the question, unless they were pre-filled', () => {
    const pre = payload('pre-tool-use');
    expect(Object.keys(pre).sort()).toEqual([...top, 'transcript_path'].sort());
    expect(pre.hook_event_name).toBe('PreToolUse');
    expect(pre.tool_input.answers).toBeUndefined();
    expect(payload('pre-tool-use-prefilled').tool_input.answers).toEqual({
      [APPROVAL_TEXT()]: 'Approve',
    });
  });
});

describe('guard-approval', () => {
  const call = (over: (p: any) => void = () => {}) => {
    const p = payload('pre-tool-use');
    over(p);
    return p as HookInput;
  };
  const question = (p: any) => p.tool_input.questions[0];

  it('lets a well-formed approval question with no answer through', () => {
    expect(guardApproval(payload('pre-tool-use'))).toEqual({ code: 0 });
  });

  it('refuses an approval question that arrives with its answer filled in', () => {
    expect(guardApproval(payload('pre-tool-use-prefilled'))).toEqual({
      code: 2,
      stderr:
        'refused: the approval question for HLD-0001 arrived with its answer filled in. ' +
        'Ask it with no answer; only the human answers it.',
    });
    const declined = call((p) => (p.tool_input.answers = { [question(p).question]: 'Not now' }));
    expect(guardApproval(declined).code).toBe(2);
  });

  it('lets pre-filled answers to ordinary questions through', () => {
    const p = call((x) => {
      x.tool_input.questions = [{ question: 'Which DB?', header: 'DB', options: [] }];
      x.tool_input.answers = { 'Which DB?': 'Postgres' };
    });
    expect(guardApproval(p).code).toBe(0);
  });

  it.each([
    ['an unknown action', (q: any) => (q.question = q.question.replace('approve', 'ship'))],
    ['an ID of the wrong kind', (q: any) => (q.question = q.question.replace('HLD', 'TASK'))],
    ['no approving option', (q: any) => (q.options = q.options.slice(1))],
    ['multi-select on', (q: any) => (q.multiSelect = true)],
  ])('refuses a malformed approval question: %s', (_what, change) => {
    const res = guardApproval(call((p) => change(question(p))));
    expect(res.code).toBe(2);
    expect(res.stderr).toMatch(
      /^refused: the approval question for \S+ is not in kodi's format: .+\. See the kodi-cli skill\.$/,
    );
    expect(res.stderr).not.toMatch(/(^|\s)--[a-z]/);
  });

  it('fails closed on a call it cannot read', () => {
    for (const input of [{}, call((p) => delete p.tool_input.questions)]) {
      const res = guardApproval(input);
      expect(res.code).toBe(2);
      expect(res.stderr).toContain('kodi approval guard');
    }
  });

  it('answers only for the question tool', () => {
    expect(guardApproval({ tool_name: 'Bash', tool_input: { command: 'ls' } }).code).toBe(0);
  });
});

describe('approval hook', () => {
  let project: ReturnType<typeof approvalProject>;
  let store: string;
  const T0 = new Date('2026-12-30T12:00:00.000Z');
  const now = () => T0;
  const token = (name: string) => JSON.parse(readFileSync(join(store, name), 'utf-8'));
  const tokens = () => (existsSync(store) ? readdirSync(store).sort() : []);

  /** The recorded PostToolUse payload, run in the project, with `answer` as the human's. */
  const answered = (answer?: string, over: (p: any) => void = () => {}) => {
    const p = payload('post-tool-use');
    p.cwd = project.dir;
    if (answer !== undefined) p.tool_response.answers[APPROVAL_TEXT()] = answer;
    over(p);
    return p as HookInput;
  };

  /** Rewrite the recorded approval question for `action` and `id`. */
  const asking = (action: string, id: string, labels: string[]) => (p: any) => {
    const text = APPROVAL_TEXT();
    const q = {
      ...p.tool_response.questions[0],
      question: text.replace('approve HLD-0001', `${action} ${id}`),
      header: id,
      options: labels.map((label) => ({ label, description: label })),
    };
    p.tool_input.questions = p.tool_response.questions = [q];
    p.tool_response.answers = { [q.question]: p.tool_response.answers[text] };
  };

  beforeEach(() => {
    project = approvalProject();
    store = approvalStoreDir(project.dir)!;
  });
  afterEach(() => rmSync(project.dir, { recursive: true, force: true }));

  it('writes the approval token from the recorded answer', () => {
    expect(approvalHook(answered(), { now })).toEqual({ code: 0 });
    expect(token('HLD-0001.approve.json')).toEqual({
      id: 'HLD-0001',
      action: 'approve',
      fingerprint: contentFingerprint(project.read('HLD-0001')),
      answer: 'Approve',
      created: '2026-12-30T12:00:00.000Z',
      expires: '2026-12-30T12:10:00.000Z',
      session_id: '00000000-0000-0000-0000-000000000000',
      tool_use_id: 'toolu_00000000000000000000000000',
    });
    expect(checkApproval(project.dir, 'HLD-0001', 'approve', { now }).ok).toBe(true);
  });

  it('reads the human answer from the tool result, not a pre-filled input', () => {
    const p = answered('Not now (Recommended)', (x) => (x.tool_input.answers = {}));
    expect(approvalHook(p, { now }).code).toBe(0);
    expect(tokens()).toEqual([]);
    const forged = answered('Not now (Recommended)');
    forged.tool_input!.answers = { [APPROVAL_TEXT()]: 'Approve' };
    approvalHook(forged, { now });
    expect(tokens()).toEqual([]);
  });

  it('replaces an earlier token: the latest answer wins', () => {
    approvalHook(answered(), { now });
    const later = () => new Date(T0.getTime() + 5 * 60_000);
    approvalHook(
      answered(undefined, (p) => (p.tool_use_id = 'toolu_second')),
      { now: later },
    );
    expect(token('HLD-0001.approve.json')).toMatchObject({
      tool_use_id: 'toolu_second',
      expires: '2026-12-30T12:15:00.000Z',
    });
  });

  it.each(['Not now (Recommended)', 'Change it', 'Approve it, please', 'approve'])(
    'deletes the pending token on any other answer: %j',
    (answer) => {
      approvalHook(answered(), { now });
      expect(tokens()).toEqual(['HLD-0001.approve.json']);
      expect(approvalHook(answered(answer), { now })).toEqual({ code: 0 });
      expect(tokens()).toEqual([]);
    },
  );

  it('records no usable approval for a deprecation that shows no reason', () => {
    const labels = ['Approve', 'Change it', 'Not now (Recommended)'];
    approvalHook(answered('Approve', asking('deprecate', 'PRD-0001', labels)), { now });
    expect(checkApproval(project.dir, 'PRD-0001', 'deprecate', { now }).ok).toBe(false);
  });

  it('approves a reopen only on "Reopen", and "Reopen" approves nothing else', () => {
    approvalHook(answered('Reopen', asking('reopen', 'HLD-0001', ['Reopen', 'Not now'])), { now });
    expect(token('HLD-0001.reopen.json')).toMatchObject({ action: 'reopen', answer: 'Reopen' });
    approvalHook(answered('Not now', asking('reopen', 'HLD-0001', ['Reopen', 'Not now'])), { now });
    expect(tokens()).toEqual([]);
    approvalHook(answered('Reopen'), { now });
    expect(tokens()).toEqual([]);
  });

  it('writes a done token for a ticket, fingerprinting the ticket file', () => {
    approvalHook(answered('Approve', asking('done', 'TASK-0001', ['Approve', 'Not now'])), { now });
    expect(token('TASK-0001.done.json')).toMatchObject({
      fingerprint: contentFingerprint(project.read('TASK-0001')),
    });
  });

  it('handles every approval question of the call, each with its own answer', () => {
    const p: any = answered();
    const prd = { ...p.tool_response.questions[0] };
    prd.question = APPROVAL_TEXT().replace('HLD-0001', 'PRD-0001');
    prd.header = 'PRD-0001';
    const ordinary = { question: 'Lunch?', header: 'Lunch', options: [], multiSelect: false };
    p.tool_response.questions.push(prd, ordinary);
    p.tool_response.answers[prd.question] = 'Approve';
    p.tool_response.answers['Lunch?'] = 'Approve';
    expect(approvalHook(p, { now }).code).toBe(0);
    expect(tokens()).toEqual(['HLD-0001.approve.json', 'PRD-0001.approve.json']);
  });

  it('cleans expired and unreadable tokens each time it opens the store', () => {
    const old = new Date(T0.getTime() - 11 * 60_000);
    writeToken(
      store,
      newToken({
        id: 'PRD-0001',
        action: 'approve',
        fingerprint: contentFingerprint(project.read('PRD-0001')),
        answer: 'Approve',
        session_id: 's',
        tool_use_id: 't',
        now: old,
      }),
    );
    writeFileSync(join(store, 'ADR-0001.approve.json'), 'garbage');
    approvalHook(answered('Not now (Recommended)'), { now });
    expect(tokens()).toEqual([]);
  });

  it('refuses, naming itself, when the answer cannot be read, and records nothing', () => {
    approvalHook(answered(), { now });
    const unreadable = [
      answered(undefined, (p) => delete p.tool_response.answers),
      answered(undefined, (p) => (p.tool_response.answers = {})),
      answered(undefined, (p) => (p.tool_response.answers[APPROVAL_TEXT()] = ['Approve'])),
      answered(undefined, (p) => delete p.session_id),
      answered(undefined, (p) => (p.tool_use_id = '')),
    ];
    for (const p of unreadable) {
      expect(approvalHook(p, { now })).toEqual({
        code: 2,
        stderr:
          "kodi approval hook: could not read the human's answer; no approval recorded. " +
          'The Claude Code payload may have changed; a kodi release fixes it.',
      });
      expect(tokens()).toEqual([]);
    }
    expect(approvalHook({}, { now }).code).toBe(2);
  });

  it('refuses, naming itself, an ID with no file, and records nothing', () => {
    const res = approvalHook(answered('Approve', asking('approve', 'ADR-0009', ['Approve'])), {
      now,
    });
    expect(res).toEqual({
      code: 2,
      stderr: 'kodi approval hook: ADR-0009 not found; no approval recorded.',
    });
    expect(tokens()).toEqual([]);
  });

  it('ignores a call with no approval question, and touches no store', () => {
    const p = answered(undefined, (x) => {
      x.tool_response.questions = [{ question: 'Lunch?', header: 'L', options: [] }];
      x.tool_response.answers = { 'Lunch?': 'Approve' };
    });
    expect(approvalHook(p, { now })).toEqual({ code: 0 });
    expect(existsSync(store)).toBe(false);
    expect(approvalHook({ tool_name: 'Bash', tool_input: { command: 'ls' } }).code).toBe(0);
  });

  it('binds the token to the content the human saw', () => {
    approvalHook(answered(), { now });
    project.write('HLD-0001', documentText('HLD-0001', 'review', 'Edited after.\n'));
    const res = checkApproval(project.dir, 'HLD-0001', 'approve', { now });
    expect(!res.ok && res.message).toContain('changed after the human approved it');
  });
});

describe('approval store guards', () => {
  let store: string;

  beforeEach(() => {
    store = approvalStoreDir(dir)!;
  });

  const edit = (file_path: string, cwd = dir) => ({ cwd, tool_input: { file_path } });
  const refusal = (path: string) =>
    `refused: ${path} is kodi's approval store; only the approval hook writes it. ` +
    `Ask the approval question instead.`;

  it('refuses an Edit or Write into the store', () => {
    const file = join(store, 'HLD-0001.approve.json');
    expect(guardAdr(edit(file))).toEqual({ code: 2, stderr: refusal(file) });
    expect(guardAdr(edit('.git/kodi-approvals/x.json')).code).toBe(2);
    expect(guardAdr(edit(store)).code).toBe(2);
    expect(guardAdr(edit(join(dir, 'docs', '..', '.git', 'kodi-approvals', 'y.json'))).code).toBe(
      2,
    );
  });

  it('refuses a file inside the store whose name starts with two dots', () => {
    expect(guardAdr(edit(join(store, '..x.json'))).code).toBe(2);
    expect(guardAdr(edit('.git/kodi-approvals/..x.json')).code).toBe(2);
    expect(guardAdr(edit(join(store, '..', 'kodi-stop-gate'))).code).toBe(0);
  });

  it('refuses a path that reaches the store through a symlink', () => {
    mkdirSync(store, { recursive: true });
    symlinkSync(store, join(dir, 'link'));
    expect(guardAdr(edit(join(dir, 'link', 'HLD-0001.approve.json'))).code).toBe(2);
  });

  it('refuses a write into the store from a worktree of the repository', () => {
    git('worktree', 'add', '-q', '-b', 'slice/wt', join(dir, 'wt'));
    expect(guardAdr(edit(join(store, 'a.json'), join(dir, 'wt'))).code).toBe(2);
  });

  it('allows files beside the store', () => {
    expect(guardAdr(edit(join(dir, '.git', 'kodi-stop-gate'))).code).toBe(0);
    expect(guardAdr(edit(join(dir, 'kodi-approvals.md'))).code).toBe(0);
  });

  it('refuses a shell command naming the store folder', () => {
    for (const command of [
      'echo {} > .git/kodi-approvals/HLD-0001.approve.json',
      'cp /tmp/t.json "$(git rev-parse --git-common-dir)/kodi-approvals/"',
      'rm -rf .git/kodi-approvals',
    ]) {
      expect(guardPush({ cwd: dir, tool_input: { command } })).toEqual({
        code: 2,
        stderr: refusal(store),
      });
    }
    expect(guardPush({ cwd: dir, tool_input: { command: 'ls .git' } }).code).toBe(0);
  });
});
