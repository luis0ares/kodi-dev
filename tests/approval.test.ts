import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  APPROVAL_STORE,
  APPROVAL_TTL_MS,
  approvalStoreDir,
  approvingLabel,
  checkApproval,
  cleanStore,
  consumeApproval,
  contentFingerprint,
  isApprovalQuestion,
  newToken,
  readApprovalQuestion,
  tokenFileName,
  writeToken,
  type ApprovalAction,
  type AskQuestion,
} from '../src/approval.js';
import { approvalProject, documentText } from './helpers/approval-project.js';

const OPTIONS: Record<ApprovalAction, string[]> = {
  approve: ['Approve', 'Change it', 'Not now (Recommended)'],
  done: ['Approve', 'Change it', 'Not now (Recommended)'],
  reopen: ['Reopen', 'Not now'],
  deprecate: ['Approve', 'Change it', 'Not now (Recommended)'],
};

/** An approval question in kodi's format, with `over` replacing any field. */
function question(action: string, id: string, over: Partial<AskQuestion> = {}): AskQuestion {
  const reason = action === 'deprecate' ? '\nReason: Nobody used it' : '';
  const labels = OPTIONS[action as ApprovalAction] ?? OPTIONS.approve;
  return {
    question: `[kodi-approval] ${action} ${id}\n${id} Notifications\nStatus: review\nOpen: 0${reason}`,
    header: id,
    options: labels.map((label) => ({ label, description: label })),
    multiSelect: false,
    ...over,
  };
}

describe('approval question format', () => {
  it('recognises a question by the marker on its first line only', () => {
    expect(isApprovalQuestion(question('approve', 'HLD-0001'))).toBe(true);
    expect(isApprovalQuestion({ question: 'Which database?' })).toBe(false);
    expect(isApprovalQuestion({ question: 'Approve?\n[kodi-approval] approve HLD-0001' })).toBe(
      false,
    );
    expect(isApprovalQuestion({ question: 42 })).toBe(false);
    expect(isApprovalQuestion(null)).toBe(false);
  });

  it('reads the action, the ID and the approving label', () => {
    expect(readApprovalQuestion(question('approve', 'PRD-0003'))).toEqual({
      ok: true,
      id: 'PRD-0003',
      action: 'approve',
      label: 'Approve',
      shown: { replaces: [], corrects: [], corrections: [] },
    });
    expect(readApprovalQuestion(question('reopen', 'HLD-0001'))).toMatchObject({
      ok: true,
      label: 'Reopen',
    });
    expect(readApprovalQuestion(question('done', 'TASK-0012'))).toMatchObject({
      ok: true,
      label: 'Approve',
    });
  });

  it('labels the approving option "Reopen" for reopen and "Approve" for every other action', () => {
    expect(approvingLabel('approve')).toBe('Approve');
    expect(approvingLabel('done')).toBe('Approve');
    expect(approvingLabel('reopen')).toBe('Reopen');
  });

  it.each([
    ['approve', 'HLD-0001'],
    ['approve', 'PRD-0001'],
    ['approve', 'FDD-0001'],
    ['approve', 'ADR-0001'],
    ['reopen', 'HLD-0001'],
    ['deprecate', 'ADR-0001'],
    ['done', 'TASK-0001'],
  ])('takes %s %s', (action, id) => {
    expect(readApprovalQuestion(question(action, id)).ok).toBe(true);
  });

  it.each([
    ['approve', 'TASK-0001'],
    ['reopen', 'PRD-0001'],
    ['reopen', 'ADR-0001'],
    ['deprecate', 'HLD-0001'],
    ['deprecate', 'TASK-0001'],
    ['done', 'HLD-0001'],
    ['approve', 'nothing'],
    ['approve', ''],
  ])('refuses %s with an ID of the wrong kind: %j', (action, id) => {
    const read = readApprovalQuestion(question(action, id, { header: id || 'x' }));
    expect(read.ok).toBe(false);
    expect(!read.ok && read.problem).toMatch(/is not a .* ID/);
  });

  it('refuses an unknown action', () => {
    const read = readApprovalQuestion(question('ship', 'HLD-0001'));
    expect(read).toMatchObject({ ok: false, id: 'HLD-0001' });
    expect(!read.ok && read.problem).toContain('unknown action "ship"');
  });

  it('refuses a question with no option labelled with the approving label', () => {
    const noApprove = question('approve', 'HLD-0001', {
      options: [{ label: 'Yes' }, { label: 'Not now' }],
    });
    expect(readApprovalQuestion(noApprove)).toMatchObject({
      ok: false,
      problem: 'no option is labelled "Approve"',
    });
    const twice = question('approve', 'HLD-0001', {
      options: [{ label: 'Approve' }, { label: 'Approve' }],
    });
    expect(readApprovalQuestion(twice).ok).toBe(false);
  });

  it('recognises "Reopen" only on a reopen question', () => {
    const reopenOnApprove = question('approve', 'HLD-0001', {
      options: [{ label: 'Reopen' }, { label: 'Not now' }],
    });
    expect(readApprovalQuestion(reopenOnApprove)).toMatchObject({
      ok: false,
      problem: 'no option is labelled "Approve"',
    });
    const approveOnReopen = question('reopen', 'HLD-0001', {
      options: [{ label: 'Approve' }, { label: 'Not now' }],
    });
    expect(readApprovalQuestion(approveOnReopen)).toMatchObject({
      ok: false,
      problem: 'no option is labelled "Reopen"',
    });
  });

  it('refuses multi-select', () => {
    expect(readApprovalQuestion(question('approve', 'HLD-0001', { multiSelect: true }))).toEqual({
      ok: false,
      id: 'HLD-0001',
      problem: 'multi-select is on',
    });
  });

  it('refuses a header that does not hold the ID', () => {
    expect(readApprovalQuestion(question('approve', 'HLD-0001', { header: 'Approval' }))).toEqual({
      ok: false,
      id: 'HLD-0001',
      problem: 'the header does not hold HLD-0001',
    });
  });
});

describe('what an approval question shows of its step', () => {
  const read = (action: string, id: string, ...lines: string[]) =>
    readApprovalQuestion(
      question(action, id, {
        question: [
          `[kodi-approval] ${action} ${id}`,
          'Title: Reason: why we alert',
          'Status: review',
          'Open questions: 0',
          'Path: docs/x.md',
          ...lines,
        ].join('\n'),
      }),
    );
  const problem = (...args: Parameters<typeof read>) => {
    const res = read(...args);
    return res.ok ? undefined : res.problem;
  };
  const REASON = 'deprecate needs one line "Reason: <why>", at most 300 characters';

  it('reads what is replaced, corrected and taken along, and the reason', () => {
    expect(
      read(
        'approve',
        'ADR-0031',
        'Replaces: ADR-0008, ADR-0013',
        'Corrects: ADR-0002',
        'Corrections taken along: ADR-0020, ADR-0024',
      ),
    ).toMatchObject({
      shown: {
        replaces: ['ADR-0008', 'ADR-0013'],
        corrects: ['ADR-0002'],
        corrections: ['ADR-0020', 'ADR-0024'],
      },
    });
    expect(
      read('deprecate', 'ADR-0013', 'Reason:  Too slow ', 'Corrections taken along: ADR-0020'),
    ).toMatchObject({
      shown: { replaces: [], corrects: [], corrections: ['ADR-0020'], reason: 'Too slow' },
    });
  });

  it.each([
    ['none', []],
    ['an empty one', ['Reason:   ']],
    ['a longer one than fits', [`Reason: ${'x'.repeat(301)}`]],
    ['two', ['Reason: a', 'Reason: b']],
    ['one of two lines', ['Reason: a', 'and more']],
    ['another spelling', ['reason: a']],
  ])('a deprecation needs one usable reason: %s', (_what, lines) => {
    expect(problem('deprecate', 'ADR-0013', ...lines)).toBe(REASON);
  });

  it('takes a reason of 300 characters', () => {
    expect(problem('deprecate', 'ADR-0013', `Reason: ${'x'.repeat(300)}`)).toBeUndefined();
  });

  it.each([
    ['approve', 'ADR-0001', 'Reason: x', 'only a deprecate question has a Reason line'],
    ['reopen', 'HLD-0001', 'Reason: x', 'only a deprecate question has a Reason line'],
    ['reopen', 'HLD-0001', 'Replaces: HLD-0002', 'it replaces nothing: remove the line'],
    ['approve', 'HLD-0001', 'Corrects: HLD-0002', 'it corrects nothing: remove the line'],
    [
      'done',
      'TASK-0001',
      'Corrections taken along: ADR-0001',
      'no correction is taken along: remove the line',
    ],
  ])('%s %s does not take "%s"', (action, id, line, expected) => {
    expect(problem(action, id, line)).toBe(expected);
  });

  it('a deprecation replaces and corrects nothing', () => {
    expect(problem('deprecate', 'ADR-0001', 'Replaces: ADR-0002', 'Reason: x')).toBe(
      'it replaces nothing: remove the line',
    );
    expect(problem('deprecate', 'ADR-0001', 'Corrects: ADR-0002', 'Reason: x')).toBe(
      'it corrects nothing: remove the line',
    );
  });

  it.each([
    'Replaces: ADR-0003, ADR-0002',
    'Replaces: ADR-0002,ADR-0003',
    'Replaces: ADR-0002, ADR-0002',
    'Replaces: ADR-2',
    'Replaces: PRD-0002',
    'Replaces: none',
    'Replaces:',
    'replaces: ADR-0002',
    ' Replaces: ADR-0002',
    'Replaces: ADR-0002\nReplaces: ADR-0003',
    'Corrects: ADR-0002, ADR-0003',
  ])('refuses a list that is not in format: %j', (line) => {
    expect(problem('approve', 'ADR-0001', ...line.split('\n'))).toMatch(/^the line ".+:" must be/);
  });

  it('refuses the lines in another order', () => {
    expect(problem('approve', 'ADR-0001', 'Corrects: ADR-0002', 'Replaces: ADR-0003')).toMatch(
      /go in this order/,
    );
  });
});

describe('fingerprint', () => {
  const body = '\n# Doc\n\nThe body.\n';

  it('is the SHA-256 of the text, 64 lowercase hex characters', () => {
    const sha = createHash('sha256').update(body).digest('hex');
    expect(contentFingerprint(body)).toBe(sha);
    expect(contentFingerprint(`---\nid: X\n---\n${body}`)).toBe(sha);
    expect(sha).toMatch(/^[0-9a-f]{64}$/);
  });

  it('ignores the front matter, so a front-matter rewrite keeps it', () => {
    const before = `---\nid: HLD-0001\nstatus: review\n---${body}`;
    const after = `---\nid: HLD-0001\nstatus: approved\nopen_questions: 0\nupdated: now\n---${body}`;
    expect(contentFingerprint(after)).toBe(contentFingerprint(before));
  });

  it('normalises line endings to LF', () => {
    const lf = `---\nid: X\n---${body}`;
    expect(contentFingerprint(lf.replace(/\n/g, '\r\n'))).toBe(contentFingerprint(lf));
  });

  it('changes with the body', () => {
    const a = `---\nid: X\n---${body}`;
    expect(contentFingerprint(a + 'More.\n')).not.toBe(contentFingerprint(a));
  });

  it('removes only the leading front-matter block', () => {
    const text = `# Doc\n\n---\nid: X\n---\n`;
    expect(contentFingerprint(text)).not.toBe(contentFingerprint('# Doc\n\n'));
  });
});

describe('approval store', () => {
  let project: ReturnType<typeof approvalProject>;
  let store: string;
  const T0 = new Date('2026-12-30T12:00:00.000Z');
  const at = (minutes: number) => () => new Date(T0.getTime() + minutes * 60_000);

  /** Write a token for `id` and `action` as the approval hook would, at `now`. */
  const approve = (id: string, action: ApprovalAction = 'approve', now = T0) =>
    writeToken(
      store,
      newToken({
        id,
        action,
        fingerprint: contentFingerprint(project.read(id)),
        answer: approvingLabel(action),
        session_id: 'session-1',
        tool_use_id: 'toolu_1',
        now,
      }),
    );

  beforeEach(() => {
    project = approvalProject();
    store = approvalStoreDir(project.dir)!;
  });
  afterEach(() => rmSync(project.dir, { recursive: true, force: true }));

  it('lives in kodi-approvals under the common git dir, outside the working tree', () => {
    expect(store).toBe(join(realpathSync(project.dir), '.git', APPROVAL_STORE));
    expect(approvalStoreDir(join(project.dir, 'docs'))).toBe(store);
  });

  it('is one store for every worktree of the repository', () => {
    const wt = join(project.dir, '..', `${project.dir.split('/').pop()}-wt`);
    const git = (...args: string[]) => execFileSync('git', ['-C', project.dir, ...args]);
    git('add', '.');
    git('commit', '-q', '-m', 'project');
    git('worktree', 'add', '-q', '-b', 'slice/x', wt);
    try {
      expect(approvalStoreDir(wt)).toBe(store);
      approve('HLD-0001');
      expect(checkApproval(wt, 'HLD-0001', 'approve', { now: at(1) }).ok).toBe(true);
    } finally {
      rmSync(wt, { recursive: true, force: true });
    }
  });

  it('has no store outside a repository', () => {
    expect(approvalStoreDir('/')).toBeUndefined();
  });

  it('writes <ID>.<action>.json holding every field, valid ten minutes', () => {
    const path = approve('PRD-0001');
    expect(path).toBe(join(store, 'PRD-0001.approve.json'));
    expect(JSON.parse(readFileSync(path, 'utf-8'))).toEqual({
      id: 'PRD-0001',
      action: 'approve',
      fingerprint: contentFingerprint(project.read('PRD-0001')),
      replaces: [],
      corrections: [],
      answer: 'Approve',
      created: '2026-12-30T12:00:00.000Z',
      expires: '2026-12-30T12:10:00.000Z',
      session_id: 'session-1',
      tool_use_id: 'toolu_1',
    });
    expect(APPROVAL_TTL_MS).toBe(10 * 60 * 1000);
  });

  it('deletes expired and unreadable tokens on every open, and keeps valid ones', () => {
    approve('HLD-0001', 'approve', at(-11)());
    approve('PRD-0001');
    writeFileSync(join(store, 'ADR-0001.approve.json'), '{ not json');
    writeFileSync(join(store, 'TASK-0001.done.json'), JSON.stringify({ id: 'TASK-0001' }));
    expect(cleanStore(store, T0)).toEqual(['HLD-0001.approve.json']);
    expect(readdirSync(store)).toEqual(['PRD-0001.approve.json']);
  });

  const NOTHING = { replaces: [], corrects: [], corrections: [] };

  describe('what the step reaches', () => {
    const SHOWN = {
      replaces: ['PRD-0002', 'PRD-0003'],
      corrects: ['PRD-0004'],
      corrections: ['PRD-0005'],
    };
    const grant = () =>
      writeToken(
        store,
        newToken({
          id: 'PRD-0001',
          action: 'approve',
          fingerprint: contentFingerprint(project.read('PRD-0001')),
          shown: SHOWN,
          answer: 'Approve',
          session_id: 's',
          tool_use_id: 't',
          now: T0,
        }),
      );
    const check = (over: Partial<typeof SHOWN>) =>
      checkApproval(project.dir, 'PRD-0001', 'approve', { now: at(1) }, { ...SHOWN, ...over });

    it('is written in the token, and passes when it is the same', () => {
      const path = grant();
      expect(JSON.parse(readFileSync(path, 'utf-8'))).toMatchObject({
        ...SHOWN,
        corrects: 'PRD-0004',
      });
      expect(check({ replaces: ['PRD-0003', 'PRD-0002'] }).ok).toBe(true);
    });

    it.each([
      [
        { replaces: ['PRD-0002'] },
        'what PRD-0001 replaces changed after the human answered (shown: PRD-0002, PRD-0003; now: PRD-0002)',
      ],
      [
        { corrects: [] },
        'what PRD-0001 corrects changed after the human answered (shown: PRD-0004; now: none)',
      ],
      [
        { corrections: ['PRD-0005', 'PRD-0006'] },
        'the corrections PRD-0001 takes along changed after the human answered (shown: PRD-0005; now: PRD-0005, PRD-0006)',
      ],
    ])('refuses a difference and deletes the token: %j', (over, message) => {
      grant();
      expect(check(over)).toEqual({
        ok: false,
        message: `refused: ${message}. Ask the approval question again.`,
      });
      expect(readdirSync(store)).toEqual([]);
    });

    it.each(['replaces', 'corrections'])('does not read a token with no %s', (field) => {
      const path = grant();
      const token = JSON.parse(readFileSync(path, 'utf-8'));
      delete token[field];
      writeFileSync(path, JSON.stringify(token));
      const res = check({});
      expect(!res.ok && res.message).toContain(`needs the human's "Approve"`);
      expect(readdirSync(store)).toEqual([]);
    });
  });

  describe('a deprecation', () => {
    const grant = (reason?: string) =>
      writeToken(
        store,
        newToken({
          id: 'PRD-0001',
          action: 'deprecate',
          fingerprint: contentFingerprint(project.read('PRD-0001')),
          shown: { ...NOTHING, reason },
          answer: 'Approve',
          session_id: 'session-1',
          tool_use_id: 'toolu_1',
          now: T0,
        }),
      );
    const check = (reason?: string) =>
      checkApproval(project.dir, 'PRD-0001', 'deprecate', { now: at(1) }, { ...NOTHING, reason });

    it('passes on the reason the human approved, spaces at both ends apart', () => {
      grant('The channel was closed');
      expect(check(' The channel was closed ').ok).toBe(true);
    });

    it('refuses another reason and deletes the token', () => {
      grant('The channel was closed');
      expect(check('Nobody used it')).toEqual({
        ok: false,
        message:
          'refused: the reason is not the one the human approved for PRD-0001. ' +
          'Ask the approval question again.',
      });
      expect(readdirSync(store)).toEqual([]);
    });

    it('takes no token without a reason, and none of another action', () => {
      grant();
      expect(check('Nobody used it').ok).toBe(false);
      expect(readdirSync(store)).toEqual([]);
      approve('PRD-0001');
      expect(check('Nobody used it').ok).toBe(false);
      expect(readdirSync(store)).toEqual(['PRD-0001.approve.json']);
    });
  });

  describe('check', () => {
    it('refuses with no token, naming the question, the label and the hook, never a flag', () => {
      const res = checkApproval(project.dir, 'HLD-0001', 'approve', { now: () => T0 });
      expect(res).toEqual({
        ok: false,
        message:
          `refused: HLD-0001 needs the human's "Approve" on the approval question (approve). ` +
          `Ask it, then run this command again. If it was answered, the approval hook ` +
          `recorded nothing: check it is wired (kodi upgrade).`,
      });
      expect(!res.ok && res.message).not.toMatch(/(^|\s)--[a-z]/);
      const reopen = checkApproval(project.dir, 'HLD-0001', 'reopen');
      expect(!reopen.ok && reopen.message).toContain(`"Reopen" on the approval question (reopen)`);
    });

    it('refuses a reference that is not an ID, and consume then touches nothing', () => {
      approve('HLD-0001');
      const outside = join(store, '..', '..', 'x.approve.json');
      writeFileSync(outside, '{}');
      for (const ref of ['../../x', 'HLD-0001/../x', '']) {
        expect(checkApproval(project.dir, ref, 'approve', { now: at(1) })).toEqual({
          ok: false,
          message: `refused: "${ref}" is not an ID.`,
        });
        consumeApproval(project.dir, ref, 'approve');
      }
      expect(existsSync(outside)).toBe(true);
      expect(readdirSync(store)).toEqual(['HLD-0001.approve.json']);
    });

    it('passes a valid token, and consume makes it single-use', () => {
      approve('HLD-0001');
      const res = checkApproval(project.dir, 'hld-1', 'approve', { now: at(9) });
      expect(res).toMatchObject({ ok: true, token: { id: 'HLD-0001', action: 'approve' } });
      consumeApproval(project.dir, 'HLD-0001', 'approve');
      expect(existsSync(join(store, tokenFileName('HLD-0001', 'approve')))).toBe(false);
      expect(checkApproval(project.dir, 'HLD-0001', 'approve', { now: at(9) }).ok).toBe(false);
    });

    it('leaves a passing token in place for a retry until it is consumed', () => {
      approve('TASK-0001', 'done');
      expect(checkApproval(project.dir, 'TASK-0001', 'done', { now: at(1) }).ok).toBe(true);
      expect(checkApproval(project.dir, 'TASK-0001', 'done', { now: at(2) }).ok).toBe(true);
    });

    it('refuses and deletes a token ten minutes after it was written', () => {
      approve('HLD-0001');
      expect(checkApproval(project.dir, 'HLD-0001', 'approve', { now: at(10) })).toEqual({
        ok: false,
        message:
          'refused: the approval of HLD-0001 (approve) expired. Ask the approval question again.',
      });
      expect(existsSync(join(store, 'HLD-0001.approve.json'))).toBe(false);
    });

    it('cleans the whole store when it checks one token', () => {
      approve('PRD-0001', 'approve', at(-20)());
      approve('HLD-0001');
      checkApproval(project.dir, 'HLD-0001', 'approve', { now: () => T0 });
      expect(readdirSync(store)).toEqual(['HLD-0001.approve.json']);
    });

    it('refuses a token for another ID or action', () => {
      approve('HLD-0001', 'approve');
      expect(checkApproval(project.dir, 'HLD-0001', 'reopen', { now: () => T0 }).ok).toBe(false);
      expect(checkApproval(project.dir, 'PRD-0001', 'approve', { now: () => T0 }).ok).toBe(false);
      writeFileSync(
        join(store, 'PRD-0001.approve.json'),
        readFileSync(join(store, 'HLD-0001.approve.json')),
      );
      expect(checkApproval(project.dir, 'PRD-0001', 'approve', { now: () => T0 }).ok).toBe(false);
      expect(existsSync(join(store, 'PRD-0001.approve.json'))).toBe(false);
    });

    it('refuses and deletes a token whose fingerprint no longer matches the file', () => {
      approve('PRD-0001');
      project.write('PRD-0001', documentText('PRD-0001', 'review', 'A changed body.\n'));
      expect(checkApproval(project.dir, 'PRD-0001', 'approve', { now: () => T0 })).toEqual({
        ok: false,
        message:
          'refused: PRD-0001 changed after the human approved it. Ask the approval question again.',
      });
      expect(existsSync(join(store, 'PRD-0001.approve.json'))).toBe(false);
    });

    it('still passes after a front-matter-only rewrite', () => {
      approve('PRD-0001');
      project.write(
        'PRD-0001',
        documentText('PRD-0001', 'approved').replace('---\n\n', 'x: 1\n---\n\n'),
      );
      expect(checkApproval(project.dir, 'PRD-0001', 'approve', { now: () => T0 }).ok).toBe(true);
    });

    it('does not check the session or the tool call', () => {
      approve('HLD-0001');
      const path = join(store, 'HLD-0001.approve.json');
      const token = JSON.parse(readFileSync(path, 'utf-8'));
      writeFileSync(path, JSON.stringify({ ...token, session_id: 'other', tool_use_id: 'other' }));
      expect(checkApproval(project.dir, 'HLD-0001', 'approve', { now: () => T0 }).ok).toBe(true);
    });
  });

  it('keeps the store out of the working tree', () => {
    approve('HLD-0001');
    const status = execFileSync('git', ['-C', project.dir, 'status', '--porcelain'], {
      encoding: 'utf-8',
    });
    expect(status).not.toContain(APPROVAL_STORE);
  });
});
