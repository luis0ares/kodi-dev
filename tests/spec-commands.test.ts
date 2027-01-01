import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Command } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gitAuthor, registerSpecCommand } from '../src/commands/spec.js';
import { loadIndex, mustGet } from '../src/spec/artifacts.js';
import { ticketContext } from '../src/spec/context.js';
import { artifactPathIn } from '../src/spec/store.js';
import { templateDef } from '../src/templates/registry.js';
import { renderArtifact, type ArtifactDocument } from '../src/templates/render.js';
import { grantApproval, hasApproval } from './helpers/approval-project.js';
import { gitRepo } from './helpers/git-repo.js';
import { sample } from './helpers/sample.js';
import { specProject } from './helpers/spec-project.js';

describe('kodi spec, from the command line', () => {
  let dir: string;
  let cwd: string;
  let stdout: string;
  let stderr: string;

  /** Run `kodi spec <args>` in the project; returns what it printed and its exit code. */
  async function spec(...args: string[]) {
    stdout = '';
    stderr = '';
    process.exitCode = 0;
    const program = new Command().exitOverride();
    registerSpecCommand(program);
    await program.parseAsync(['node', 'kodi', 'spec', ...args]);
    const code = process.exitCode;
    process.exitCode = 0;
    return { stdout, stderr, code };
  }
  const json = async (...args: string[]) => JSON.parse((await spec(...args, '--json')).stdout);
  const specCommand = () => {
    const program = new Command();
    registerSpecCommand(program);
    return program.commands.find((c) => c.name() === 'spec')!;
  };

  beforeEach(() => {
    cwd = process.cwd();
    dir = gitRepo('# Project\n');
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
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

  /** Fill an HLD so it is complete, as the plan-writer leaves it. */
  function fillHld(id: string) {
    const a = mustGet(loadIndex(join(dir, 'docs', 'hld')), id);
    const def = templateDef('hld', 'feature');
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const body: ArtifactDocument = {
      frontMatter: a.frontMatter,
      skeleton: doc.skeleton,
      sections: {
        ...doc.sections,
        derivedArtifacts: [{ artifact: 'prd', type: 'feature', name: 'Planned' }],
      },
    };
    writeFileSync(a.path, renderArtifact(body, def, def.frontMatterFields));
  }

  it('new hld prints the ID and the path, with the author from git', async () => {
    const created = await json('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    expect(created).toMatchObject({
      id: 'HLD-0001',
      kind: 'hld',
      type: 'feature',
      status: 'draft',
      open_questions: 0,
      name: 'Notifications',
      path: join('docs', 'hld', '0001-notifications', 'hld-0001-notifications.md'),
    });
    expect(readFileSync(join(dir, created.path), 'utf-8')).toContain('author: t <t@example.com>');

    const human = await spec(
      'new',
      'hld',
      '--type',
      'module',
      '--name',
      'Billing',
      '--slug',
      'bill',
    );
    expect(human.stdout).toBe(
      `Created HLD-0002 (module, draft)\n${join('docs', 'hld', '0002-bill', 'hld-0002-bill.md')}\n`,
    );
  });

  it('refuses instead of crashing: a gate, an unknown ID, a ticket kind', async () => {
    await spec('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    const gate = await spec(
      'new',
      'prd',
      '--type',
      'feature',
      '--name',
      'Opt-in',
      '--from',
      'hld-1',
    );
    expect(gate.code).toBe(1);
    expect(gate.stderr).toContain('HLD-0001 is draft; the HLD must be approved');
    expect((await spec('get', 'PRD-0009')).stderr).toBe('PRD-0009 does not exist\n');
    await expect(spec('new', 'ticket', '--type', 'task', '--name', 'Nope')).rejects.toThrow(
      /kodi tickets create -f/,
    );
  });

  it('next-id, list and get read the documents', async () => {
    await spec('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    expect((await spec('next-id', 'hld')).stdout).toBe('HLD-0002\n');
    expect((await spec('next-id', 'adr')).stdout).toBe('ADR-0001\n');
    expect(await json('list')).toHaveLength(1);
    expect(await json('list', 'prd')).toEqual([]);
    expect(await json('list', 'hld', '--status', 'approved')).toEqual([]);
    expect((await spec('list')).stdout).toMatch(
      /^HLD-0001 {2}feature {6}draft {7}open questions: 0 {2}Notifications\n$/,
    );
    const got = await json('get', 'hld-1');
    expect(got.frontMatter.id).toBe('HLD-0001');
    expect(got.path).toContain('hld-0001-notifications.md');
  });

  it('lint exits 1 on an error and --fix rewrites the count', async () => {
    const { path } = await json('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    expect((await spec('lint')).stdout).toBe('1 artifact clean\n');
    const file = join(dir, path);
    writeFileSync(
      file,
      readFileSync(file, 'utf-8').replace('| 1 |  |  |  |', '| 1 | Which channels? |  |  |'),
    );
    const red = await spec('lint', 'HLD-0001');
    expect(red.code).toBe(1);
    expect(red.stdout).toContain('✗ OQ-02');
    expect(red.stdout).toContain('1 error, 0 warnings');
    const fixed = await spec('lint', 'HLD-0001', '--fix');
    expect(fixed.code).toBe(0);
    expect(fixed.stdout).toBe('HLD-0001: rewrote open_questions: 1\n1 artifact clean\n');
    expect((await json('get', 'HLD-0001')).frontMatter.open_questions).toBe(1);
  });

  it('set-status approves only on the approval token of the human answer', async () => {
    await spec('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    const agent = await spec('set-status', 'HLD-0001', 'approved');
    expect(agent.code).toBe(1);
    expect(agent.stderr).toContain(
      `HLD-0001 needs the human's "Approve" on the approval question (approve)`,
    );
    expect(agent.stderr).not.toMatch(/(^|\s)--[a-z]/);
    // No option stands in for the token.
    const setStatus = specCommand().commands.find((c) => c.name() === 'set-status')!;
    expect(setStatus.options.map((o) => o.long)).toEqual(['--json']);

    grantApproval(dir, 'HLD-0001', 'approve');
    const unfilled = await spec('set-status', 'HLD-0001', 'approved');
    expect(unfilled.code).toBe(1);
    expect(unfilled.stderr).toContain('HLD-0001 cannot move to approved');
    expect(hasApproval(dir, 'HLD-0001', 'approve')).toBe(true);

    fillHld('HLD-0001');
    grantApproval(dir, 'HLD-0001', 'approve');
    expect((await spec('set-status', 'HLD-0001', 'approved')).stdout).toBe('HLD-0001 → approved\n');
    expect((await json('get', 'HLD-0001')).frontMatter).toMatchObject({
      status: 'approved',
      approved_by: 't <t@example.com>',
    });
    expect(hasApproval(dir, 'HLD-0001', 'approve')).toBe(false);

    expect((await spec('set-status', 'HLD-0001', 'draft')).stderr).toContain(
      `HLD-0001 needs the human's "Reopen" on the approval question (reopen)`,
    );
    grantApproval(dir, 'HLD-0001', 'reopen');
    expect((await spec('set-status', 'HLD-0001', 'draft')).stdout).toBe('HLD-0001 → draft\n');
    expect((await json('get', 'HLD-0001')).frontMatter).not.toHaveProperty('approved_by');
  });

  it('ready exits 1 until the chain is approved, and says what blocks', async () => {
    await spec('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    const human = await spec('ready', 'HLD-0001');
    expect(human.code).toBe(1);
    expect(human.stdout).toContain('✗ draft, not approved');
    expect(human.stdout).toContain('HLD-0001 is not ready for tickets.');
    const data = await json('ready', 'HLD-0001');
    expect(data).toMatchObject({ id: 'HLD-0001', ready: false });
    expect(data.artifacts[0]).toMatchObject({ status: 'draft', open_questions: 0 });
  });

  it('link and index need something to do, and an HLD', async () => {
    await spec('new', 'hld', '--type', 'feature', '--name', 'Notifications');
    expect((await spec('link', 'HLD-0001')).stderr).toBe('link needs --from or --adr\n');
    expect((await spec('index', 'HLD-0001')).stdout).toBe(
      'HLD-0001: Derived Artifacts is current\n',
    );
    const noBy = await spec('supersede', 'ADR-0001');
    expect(noBy.code).toBe(1);
    expect(noBy.stderr).toBe('supersede needs --by <ID of the replacement>, or --cancel\n');
    expect((await spec('supersede', 'ADR-0001', '--by', 'ADR-0002', '--cancel')).stderr).toBe(
      'supersede takes --by or --cancel, not both\n',
    );
    await expect(spec('supersede', 'ADR-0001', '--by', 'ADR-0002', '--force')).rejects.toThrow(
      /unknown option/,
    );
    expect((await spec('amend', 'ADR-0001')).stderr).toBe(
      'amend needs --by <ID of the correction>\n',
    );
    expect((await spec('amend', 'ADR-0001', '--cancel')).code).toBe(1);
    expect((await spec('set-status', 'HLD-0001', 'deprecated')).stderr).toContain(
      'cannot move to "deprecated"',
    );
  });

  it('no command that a human decides has an option that stands in for the token', () => {
    const options = (name: string) =>
      specCommand()
        .commands.find((c) => c.name() === name)!
        .options.map((o) => o.long);
    expect(options('deprecate')).toEqual(['--reason', '--json']);
    expect(options('supersede')).toEqual(['--by', '--cancel', '--json']);
    expect(options('amend')).toEqual(['--by', '--cancel', '--json']);
  });

  it('the help of amend tells it apart from the command that edits a ticket', () => {
    const amend = specCommand().commands.find((c) => c.name() === 'amend')!;
    expect(amend.helpInformation().replace(/\s+/g, ' ')).toContain(
      'Not kodi tickets amend, which edits the content of a ticket',
    );
  });

  it('needs a git identity to sign an artifact', () => {
    expect(() => gitAuthor(dir, () => '')).toThrow(/set user.name and user.email/);
    expect(gitAuthor(dir)).toBe('t <t@example.com>');
  });
});

describe('replacing, correcting and deprecating, from the command line', () => {
  let p: ReturnType<typeof specProject>;
  let cwd: string;
  let prd: string;
  let printed: { stdout: string; stderr: string };
  beforeEach(() => {
    p = specProject();
    const hld = p.approvedHld();
    prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    cwd = process.cwd();
    process.chdir(p.dir);
    for (const stream of ['stdout', 'stderr'] as const) {
      vi.spyOn(process[stream], 'write').mockImplementation((chunk) => {
        printed[stream] += String(chunk);
        return true;
      });
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.chdir(cwd);
    rmSync(p.dir, { recursive: true, force: true });
  });
  async function spec(...args: string[]) {
    printed = { stdout: '', stderr: '' };
    process.exitCode = 0;
    const program = new Command().exitOverride();
    registerSpecCommand(program);
    await program.parseAsync(['node', 'kodi', 'spec', ...args]);
    const code = process.exitCode;
    process.exitCode = 0;
    return { ...printed, code };
  }
  const ready = (name: string) => {
    const id = p.sibling(prd, name);
    p.fill(id);
    return id;
  };

  it('shows in get what the answer would reach, and in set-status what it changed', async () => {
    const correction = ready('Correction');
    expect((await spec('amend', prd, '--by', correction)).stdout).toBe(
      `${prd} will be corrected by ${correction}: it stays approved until ${correction} is approved\n`,
    );
    expect((await spec('get', correction)).stdout).toMatch(new RegExp(`\ncorrects: ${prd}\n$`));
    await spec('set-status', correction, 'review');
    p.grant(correction, 'approve');
    expect((await spec('set-status', correction, 'approved')).stdout).toBe(
      `${correction} → approved\n${prd} → amended, corrected by ${correction}\n`,
    );
    expect((await spec('get', prd)).stdout).toMatch(new RegExp(`\ntakes along: ${correction}\n$`));

    const next = ready('Opt-in v2');
    expect((await spec('supersede', prd, '--by', next)).stdout).toBe(
      `${prd} will be superseded by ${next}: it stays amended until ${next} is approved\n`,
    );
    expect(JSON.parse((await spec('get', next, '--json')).stdout)).toMatchObject({
      replaces: [prd],
      takesAlong: [correction],
    });
    await spec('set-status', next, 'review');
    p.grant(next, 'approve');
    expect(JSON.parse((await spec('set-status', next, 'approved', '--json')).stdout)).toEqual({
      id: next,
      status: 'approved',
      superseded: [prd, correction],
      amended: [],
    });
    const got = JSON.parse((await spec('get', next, '--json')).stdout);
    expect(Object.keys(got)).toEqual(['path', 'frontMatter']);

    const listed = await spec('ready', 'HLD-0001');
    expect(listed.code).toBe(0);
    expect(listed.stdout).toContain(`left out: superseded by ${next}`);
  });

  it('withdraws what it named', async () => {
    const other = ready('Other');
    await spec('amend', prd, '--by', other);
    expect((await spec('amend', prd, '--by', other, '--cancel')).stdout).toBe(
      `${prd}: correction ${other} withdrawn, still approved\n`,
    );
    await spec('supersede', prd, '--by', other);
    expect((await spec('supersede', prd, '--cancel')).stdout).toBe(
      `${prd}: replacement withdrawn, still approved\n`,
    );
  });

  it('deprecates with a reason, listing what leaves and what stays', async () => {
    const correction = p.correct(prd);
    const child = p.create({ kind: 'prd', type: 'general', name: 'Child', from: [prd] });
    p.approve(child);
    expect((await spec('deprecate', prd)).stderr).toMatch(/^deprecate needs --reason/);
    const refused = await spec('deprecate', prd, '--reason', 'Dropped');
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain(`${prd} needs the human's "Approve"`);
    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Dropped');
    expect((await spec('deprecate', prd, '--reason', 'Dropped')).stdout).toBe(
      [
        `${prd} → deprecated`,
        `${correction} → deprecated, with ${prd}`,
        'Still in force, and derived from what was deprecated; decide about each one:',
        `${child}  approved  Child`,
        '',
      ].join('\n'),
    );
  });

  it('says what became of the document a deprecated correction corrected', async () => {
    const correction = p.correct(prd);
    grantApproval(p.dir, correction, 'deprecate', new Date(), 'Wrong');
    expect((await spec('deprecate', correction, '--reason', 'Wrong')).stdout).toBe(
      `${correction} → deprecated\n${prd} → approved, no longer corrected by ${correction}\n`,
    );
    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Dropped');
    expect(
      JSON.parse((await spec('deprecate', prd, '--reason', 'Dropped', '--json')).stdout),
    ).toEqual({
      id: prd,
      status: 'deprecated',
      deprecated_reason: 'Dropped',
      deprecated: [],
      still_in_force: [],
    });
  });
});

describe('the context of a ticket', () => {
  let p: ReturnType<typeof specProject>;
  beforeEach(() => {
    p = specProject();
  });
  afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

  /** Write a ticket file into the HLD folder, as `kodi tickets create` will. */
  function ticket(hld: string, frontMatter: Record<string, unknown>, sections: object) {
    const def = templateDef('ticket', 'task', 'local');
    const doc = sample(def.schema('complete')) as ArtifactDocument;
    const body = {
      ...doc,
      frontMatter: { ...doc.frontMatter, ...frontMatter },
      sections: { ...doc.sections, ...sections },
    };
    const path = artifactPathIn(p.get(hld).hldFolder, 'ticket', 1, 'sample-slug');
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, renderArtifact(body, def, def.frontMatterFields));
  }

  it('prints the whole ticket, then only what it cites of each artifact', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd, {
      requirements: {
        functional: [
          { id: 'FR-01', requirement: 'A user opts in per channel', priority: 'Must' },
          { id: 'FR-02', requirement: 'A user opts out per channel', priority: 'Should' },
        ],
        nonFunctional: [],
      },
    });
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.fill(adr, { decision: ['We will use the existing job queue'] });
    ticket(
      hld,
      { id: 'TASK-0001', derived_from: [prd, fdd], related_adrs: [adr], depends_on: [] },
      {
        acceptanceCriteria: [`${prd}#FR-01: a user opts in per channel`, 'Linter passes'],
        technicalNotes: [
          `Contract: ${fdd}#UC-01, not ${fdd}#UC-09`,
          `Stories: ${prd}#US-01`,
          `${prd}#success-metrics`,
        ],
      },
    );

    const index = loadIndex(p.root);
    const text = ticketContext(index, mustGet(index, 'TASK-0001'));
    const [own, ...cited] = text.split('\n\n---\n\n');
    expect(own).toBe(mustGet(index, 'TASK-0001').text.trimEnd());
    expect(cited.map((c) => c.split('\n')[0])).toEqual([
      '## PRD-0001 — Opt-in (prd feature, approved)',
      '## FDD-0001 — Flow (fdd feature, draft)',
      '## ADR-0001 — Queue (adr lightweight, draft)',
    ]);

    const [fromPrd, fromFdd, fromAdr] = cited;
    expect(fromPrd).toContain('| FR-01 | A user opts in per channel | Must |');
    expect(fromPrd).not.toContain('FR-02');
    expect(fromPrd).toContain('### US-01 Acceptance Criteria');
    expect(fromPrd).toContain('### PRD-0001#success-metrics\n\n| Metric | Baseline |');
    expect(fromPrd).not.toContain('## 2. Problem Statement');
    expect(fromFdd).toContain('### FDD-0001#UC-01\n\n### UC-01: {use case name}\n\n- **Actor:**');
    expect(fromFdd).toContain('### FDD-0001#UC-09\n\n(not found in the document)');
    expect(fromAdr).toContain('### Decision\n\n- We will use the existing job queue');
    expect(fromAdr).not.toContain('Consequences');
  });

  it('names the corrections of an amended document, each before its own', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    const first = p.correct(prd);
    const second = p.correct(prd);
    const nested = p.correct(first);
    ticket(hld, { id: 'TASK-0001', derived_from: [prd], related_adrs: [], depends_on: [] }, {});
    const index = loadIndex(p.root);
    const line = (id: string, of: string) =>
      `Corrected by: ${id} — Corrects ${of} (${relative(p.dir, p.get(id).path)}). Read it with ` +
      'this document; where they differ, the correction holds.';
    expect(ticketContext(index, mustGet(index, 'TASK-0001'))).toContain(
      `## ${prd} — Opt-in (prd general, amended)\n\n` +
        [line(first, prd), line(nested, first), line(second, prd)].join('\n') +
        '\n\n(the ticket cites no part',
    );
  });

  it('says so when the ticket points at a document and cites no part of it', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    ticket(hld, { id: 'TASK-0001', derived_from: [prd], related_adrs: [], depends_on: [] }, {});
    const index = loadIndex(p.root);
    expect(ticketContext(index, mustGet(index, 'TASK-0001'))).toContain(
      '## PRD-0001 — Opt-in (prd general, draft)\n\n(the ticket cites no part of this document)',
    );
    expect(() => ticketContext(index, mustGet(index, prd))).toThrow(/PRD-0001 is not a ticket/);
  });
});
