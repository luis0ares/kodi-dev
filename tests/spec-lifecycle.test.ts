import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listOf, statusOf } from '../src/spec/artifacts.js';
import { currentDerivedRows } from '../src/spec/chain.js';
import { formatCreated } from '../src/spec/dates.js';
import {
  amend,
  cancelAmend,
  changeLinks,
  deprecate,
  readiness,
  setStatus,
  slugify,
  supersede,
  cancelSupersede,
} from '../src/spec/lifecycle.js';
import { correctionsOf, reachOf } from '../src/spec/links.js';
import { hasComment } from '../src/templates/markdown.js';
import { grantApproval, hasApproval } from './helpers/approval-project.js';
import { APPROVER, AUTHOR, specProject } from './helpers/spec-project.js';

let p: ReturnType<typeof specProject>;
beforeEach(() => {
  p = specProject();
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(p.dir, { recursive: true, force: true });
});

const status = (id: string) => statusOf(p.get(id));
const move = (id: string, to: string) => setStatus(p.index(), p.get(id), to);

describe('creating an HLD', () => {
  it('gets its own folder, the first number, a draft status and the front matter of the CLI', () => {
    const id = p.create({ kind: 'hld', type: 'feature', name: 'Notification preferences' });
    expect(id).toBe('HLD-0001');
    const hld = p.get(id);
    expect(hld.path).toBe(
      join(p.root, '0001-notification-preferences', 'hld-0001-notification-preferences.md'),
    );
    expect(hld.frontMatter).toMatchObject({
      id: 'HLD-0001',
      slug: 'notification-preferences',
      name: 'Notification preferences',
      artifact: 'hld',
      type: 'feature',
      status: 'draft',
      author: AUTHOR,
      open_questions: 0,
    });
    expect(String(hld.frontMatter.created)).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \(UTC[+-]\d{2}:\d{2}\)$/,
    );
    expect(Object.keys(hld.frontMatter)).not.toContain('derived_from');
    expect(hasComment(hld.text)).toBe(false);
    expect(hld.text).toContain('# Notification preferences');
  });

  it('numbers the next one after it, and takes --slug as given', () => {
    p.create({ kind: 'hld', type: 'feature', name: 'First' });
    const id = p.create({ kind: 'hld', type: 'module', name: 'Billing module', slug: 'billing' });
    expect(id).toBe('HLD-0002');
    expect(existsSync(join(p.root, '0002-billing', 'hld-0002-billing.md'))).toBe(true);
  });

  it('refuses a type the kind does not have, a short name and a bad slug', () => {
    expect(() => p.create({ kind: 'hld', type: 'epic', name: 'Billing' })).toThrow(
      /no type "epic": use one of feature, module/,
    );
    expect(() => p.create({ kind: 'hld', type: 'feature', name: 'ab' })).toThrow(/3 characters/);
    expect(() =>
      p.create({ kind: 'hld', type: 'feature', name: 'Billing', slug: 'Bad Slug' }),
    ).toThrow(/kebab-case/);
  });
});

describe('creation gates', () => {
  it('refuses a PRD, an ADR or an FDD while the HLD is a draft', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    expect(() => p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] })).toThrow(
      /HLD-0001 is draft; the HLD must be approved/,
    );
    expect(() =>
      p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] }),
    ).toThrow(/HLD-0001 is draft/);
    expect(p.index().all.map((a) => a.id)).toEqual(['HLD-0001']);
  });

  it('creates a PRD from an approved HLD, inside the HLD folder', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    expect(prd).toBe('PRD-0001');
    expect(p.get(prd).path).toBe(join(p.get(hld).hldFolder, 'prds', 'prd-0001-opt-in.md'));
    expect(p.get(prd).frontMatter).toMatchObject({
      status: 'draft',
      derived_from: ['HLD-0001'],
      related_adrs: [],
      superseded_by: null,
    });
  });

  it('needs --from, of a kind the document can derive from', () => {
    const hld = p.approvedHld();
    expect(() => p.create({ kind: 'prd', type: 'feature', name: 'Opt-in' })).toThrow(
      /PRD needs --from: HLD or PRD/,
    );
    expect(() => p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [hld] })).toThrow(
      /HLD-0001 is a HLD; derived_from of FDD takes PRD/,
    );
    expect(() =>
      p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: ['HLD-0009'] }),
    ).toThrow(/HLD-0009 does not exist/);
    expect(() =>
      p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld], adrs: [hld] }),
    ).toThrow(/related_adrs of PRD takes ADR/);
  });

  it('lets a PRD derive from a parent PRD', () => {
    const hld = p.approvedHld();
    const epic = p.create({ kind: 'prd', type: 'epic', name: 'Preferences', from: [hld] });
    const child = p.create({ kind: 'prd', type: 'feature', name: 'Quiet hours', from: [epic] });
    expect(listOf(p.get(child), 'derived_from')).toEqual([epic]);
    expect(p.get(child).hldFolder).toBe(p.get(hld).hldFolder);
  });

  it('creates an ADR from a PRD still in draft, as long as the root HLD is approved', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Use the queue', from: [prd] });
    expect(p.get(adr).path).toContain(join('adrs', 'adr-0001-use-the-queue.md'));
    expect(p.get(adr).frontMatter).toMatchObject({ derived_from: [prd], superseded_by: null });
    expect(Object.keys(p.get(adr).frontMatter)).not.toContain('related_adrs');
  });

  it('adds a new ADR to the PRD it came from with --link-back', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    const adr = p.create({
      kind: 'adr',
      type: 'full',
      name: 'Message broker',
      from: [prd, hld],
      linkBack: true,
    });
    expect(listOf(p.get(prd), 'related_adrs')).toEqual([adr]);
    expect(() =>
      p.create({ kind: 'prd', type: 'feature', name: 'Other', from: [hld], linkBack: true }),
    ).toThrow(/--link-back is for an ADR/);
  });

  it('refuses an FDD until its PRD is in force', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    expect(() => p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] })).toThrow(
      /PRD-0001 is draft; an FDD needs its PRD in force \(approved or amended\)/,
    );
    p.approve(prd);
    p.correct(prd);
    expect(status(prd)).toBe('amended');
    const fdd = p.create({ kind: 'fdd', type: 'integration', name: 'SMS gateway', from: [prd] });
    expect(p.get(fdd).path).toContain(join('fdds', 'fdd-0001-sms-gateway.md'));
  });

  it('blocks new derived documents while an approved HLD is reopened, and keeps the old ones', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    p.human(hld, 'draft');
    expect(status(prd)).toBe('approved');
    expect(() => p.create({ kind: 'prd', type: 'feature', name: 'More', from: [hld] })).toThrow(
      /HLD-0001 is draft/,
    );
    expect(() => p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] })).toThrow(
      /HLD-0001 is draft/,
    );
    expect(() =>
      p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [prd] }),
    ).toThrow(/HLD-0001 is draft/);
  });

  it('numbers each kind across every HLD folder', () => {
    const first = p.approvedHld('First');
    const second = p.approvedHld('Second');
    expect(p.create({ kind: 'prd', type: 'feature', name: 'One', from: [first] })).toBe('PRD-0001');
    expect(p.create({ kind: 'prd', type: 'feature', name: 'Two', from: [second] })).toBe(
      'PRD-0002',
    );
    expect(p.create({ kind: 'adr', type: 'lightweight', name: 'Aaa', from: [second] })).toBe(
      'ADR-0001',
    );
    expect(p.get('PRD-0002').hldFolder).toBe(p.get(second).hldFolder);
  });
});

describe('the Derived Artifacts table of the HLD', () => {
  it('gives a planned row its ID when the artifact is created, and adds the unplanned', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    p.approve(hld, {
      derivedArtifacts: [
        { artifact: 'prd', type: 'feature', name: 'Opt-in' },
        { artifact: 'adr', type: 'lightweight', name: 'Later decision' },
      ],
    });
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'opt-in', from: [hld] });
    const extra = p.create({ kind: 'prd', type: 'general', name: 'Unplanned', from: [hld] });
    expect(currentDerivedRows(p.index(), p.get(hld))).toEqual([
      { artifact: 'prd', type: 'feature', name: 'opt-in', id: prd },
      { artifact: 'adr', type: 'lightweight', name: 'Later decision' },
      { artifact: 'prd', type: 'general', name: 'Unplanned', id: extra },
    ]);
    expect(status(hld)).toBe('approved');
  });

  it('lists what derives through another artifact too', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [prd] });
    expect(currentDerivedRows(p.index(), p.get(hld)).map((r) => r.id)).toEqual([
      undefined,
      prd,
      adr,
    ]);
  });
});

describe('the status of an HLD', () => {
  it('is approved by a human only, straight from draft', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    p.fill(hld);
    expect(() => move(hld, 'approved')).toThrow(
      /HLD-0001 needs the human's "Approve" on the approval question \(approve\)/,
    );
    p.human(hld, 'approved');
    expect(status(hld)).toBe('approved');
  });

  it('has no review', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    p.fill(hld);
    expect(() => move(hld, 'review')).toThrow(/cannot move to "review".*can move to: approved/);
  });

  it('cannot be approved with an open question, or unfilled', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    expect(() => p.human(hld, 'approved')).toThrow(/HLD-0001 cannot move to approved/);
    p.fill(hld, { openQuestions: [{ question: 'Which channels?', owner: 'Ada', due: '' }] });
    expect(p.get(hld).frontMatter.open_questions).toBe(1);
    expect(() => p.human(hld, 'approved')).toThrow(/OQ-01/);
    expect(status(hld)).toBe('draft');
  });

  it('is reopened by a human only', () => {
    const hld = p.approvedHld();
    expect(() => move(hld, 'draft')).toThrow(
      /HLD-0001 needs the human's "Reopen" on the approval question \(reopen\)/,
    );
    p.human(hld, 'draft');
    expect(status(hld)).toBe('draft');
  });
});

describe('the status of a PRD, an FDD or an ADR', () => {
  let hld: string;
  let prd: string;
  beforeEach(() => {
    hld = p.approvedHld();
    prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
  });

  it('moves to review by an agent, once it is filled and has no open question', () => {
    expect(() => move(prd, 'review')).toThrow(/PRD-0001 cannot move to review/);
    p.fill(prd, { openQuestions: [{ question: 'Per channel?', owner: '', due: '' }] });
    expect(() => move(prd, 'review')).toThrow(/OQ-01/);
    p.fill(prd);
    move(prd, 'review');
    expect(status(prd)).toBe('review');
  });

  it('goes back to draft from review without a human', () => {
    p.fill(prd);
    move(prd, 'review');
    move(prd, 'draft');
    expect(status(prd)).toBe('draft');
  });

  it('is approved by a human only, and only from review', () => {
    p.fill(prd);
    expect(() => move(prd, 'approved')).toThrow(/is draft and cannot move to "approved"/);
    move(prd, 'review');
    expect(() => move(prd, 'approved')).toThrow(/PRD-0001 needs the human's "Approve"/);
    p.human(prd, 'approved');
    expect(status(prd)).toBe('approved');
  });

  it('cannot be approved while an ADR that binds it is not', () => {
    const adr = p.create({
      kind: 'adr',
      type: 'lightweight',
      name: 'Queue',
      from: [prd],
      linkBack: true,
    });
    p.fill(prd);
    move(prd, 'review');
    expect(() => p.human(prd, 'approved')).toThrow(
      /PRD-0001 cannot be approved before ADR-0001 \(draft\)/,
    );
    p.approve(adr);
    p.human(prd, 'approved');
    expect(status(prd)).toBe('approved');
  });

  it('cannot be approved with a TBD left', () => {
    p.fill(prd, { usersAndUseCases: [{ user: 'Admin', need: 'TBD', useCase: 'Set it' }] });
    move(prd, 'review');
    expect(() => p.human(prd, 'approved')).toThrow(/SEC-04.*TBD/s);
  });

  it('reaches superseded, amended and deprecated by other commands, and never leaves the final ones', () => {
    p.approve(prd);
    expect(() => move(prd, 'superseded')).toThrow(
      /becomes superseded when its replacement is approved. Name it: kodi spec supersede PRD-0001 --by/,
    );
    expect(() => move(prd, 'amended')).toThrow(
      /becomes amended when its correction is approved. Name it: kodi spec amend PRD-0001 --by/,
    );
    expect(() => move(prd, 'deprecated')).toThrow(
      'PRD-0001 is deprecated with: kodi spec deprecate PRD-0001 --reason "<why>"',
    );
    expect(() => move(prd, 'draft')).toThrow(/A document in force is replaced/);
    const by = p.replace(prd);
    p.deprecate(by);
    for (const to of ['draft', 'review', 'approved', 'amended', 'deprecated', 'superseded']) {
      expect(() => move(prd, to)).toThrow(/superseded is final/);
      expect(() => move(by, to)).toThrow(/deprecated is final/);
    }
  });

  it('holds an FDD until the PRD it derives from and its ADRs are in force', () => {
    p.approve(prd);
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    const adr = p.create({
      kind: 'adr',
      type: 'lightweight',
      name: 'Queue',
      from: [fdd],
      linkBack: true,
    });
    p.fill(fdd, {
      functionalRequirements: [{ id: 'FR-01', requirement: 'Opt in', source: `${prd}#FR-01` }],
    });
    move(fdd, 'review');
    expect(() => p.human(fdd, 'approved')).toThrow(/before ADR-0001 \(draft\)/);
    p.approve(adr);
    p.correct(adr);
    p.correct(prd);
    p.human(fdd, 'approved');
    expect(status(fdd)).toBe('approved');
    const later = p.sibling(fdd, 'Later flow');
    p.fill(later, { functionalRequirements: [{ id: 'FR-01', requirement: 'Opt in' }] });
    move(later, 'review');
    p.replace(prd);
    expect(() => p.human(later, 'approved')).toThrow(/before PRD-0001 \(superseded\)/);
  });

  it('refuses a status that does not exist', () => {
    expect(() => move(prd, 'accepted')).toThrow(/cannot move to "accepted"/);
  });
});

describe('the approval token of a human-only move', () => {
  let hld: string;
  beforeEach(() => {
    hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    p.fill(hld);
  });
  const git = (...args: string[]) => execFileSync('git', ['-C', p.dir, ...args], { stdio: 'pipe' });

  it('refuses without one, naming the question and the hook, never a flag', () => {
    let message = '';
    try {
      move(hld, 'approved');
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/HLD-0001 needs the human's "Approve" on the approval question/);
    expect(message).toMatch(/the approval hook recorded nothing/);
    expect(message).not.toMatch(/(^|\s)--[a-z]/);
    expect(status(hld)).toBe('draft');
  });

  it('refuses an expired one and deletes it', () => {
    p.grant(hld, 'approve', new Date(Date.now() - 11 * 60 * 1000));
    expect(() => move(hld, 'approved')).toThrow(
      /the approval of HLD-0001 \(approve\) expired. Ask the approval question again/,
    );
    expect(hasApproval(p.dir, hld, 'approve')).toBe(false);
    expect(status(hld)).toBe('draft');
  });

  it('refuses one for another ID or another action', () => {
    const other = p.create({ kind: 'hld', type: 'feature', name: 'Billing' });
    p.grant(other, 'approve');
    p.grant(hld, 'reopen');
    expect(() => move(hld, 'approved')).toThrow(/HLD-0001 needs the human's "Approve"/);
    expect(status(hld)).toBe('draft');
  });

  it('refuses one whose content changed after the answer, and deletes it', () => {
    p.grant(hld, 'approve');
    p.write(hld, p.read(hld) + '\nOne more line.\n');
    expect(() => move(hld, 'approved')).toThrow(
      /HLD-0001 changed after the human approved it. Ask the approval question again/,
    );
    expect(hasApproval(p.dir, hld, 'approve')).toBe(false);
  });

  it('records the git user and the date on approval, and consumes the token', () => {
    const now = new Date(2026, 11, 27, 14, 30);
    p.grant(hld, 'approve', now);
    setStatus(p.index(), p.get(hld), 'approved', { now: () => now });
    expect(p.get(hld).frontMatter).toMatchObject({
      status: 'approved',
      approved_by: APPROVER,
      approved_at: formatCreated(now),
    });
    expect(p.read(hld)).toMatch(/\ncreated: .*\napproved_by: .*\napproved_at: .*\nopen_questions/);
    expect(hasApproval(p.dir, hld, 'approve')).toBe(false);
    expect(() => move(hld, 'draft')).toThrow(/needs the human's "Reopen"/);
  });

  it('clears the approver when an HLD is reopened, and consumes the reopen token', () => {
    p.human(hld, 'approved');
    p.human(hld, 'draft');
    const fm = p.get(hld).frontMatter;
    expect(fm.status).toBe('draft');
    expect(fm).not.toHaveProperty('approved_by');
    expect(fm).not.toHaveProperty('approved_at');
    expect(hasApproval(p.dir, hld, 'reopen')).toBe(false);
  });

  it('refuses before writing when the git identity is unset, and keeps the token for a retry', () => {
    p.grant(hld, 'approve');
    // Only the repository's own identity counts: no global or system one to fall back on.
    vi.stubEnv('GIT_CONFIG_GLOBAL', join(p.dir, 'no-global-config'));
    vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
    git('config', '--unset', 'user.email');
    expect(() => move(hld, 'approved')).toThrow(
      /HLD-0001 cannot record its approver: git user.name or user.email is not set. Run git config user.name/,
    );
    expect(status(hld)).toBe('draft');
    expect(hasApproval(p.dir, hld, 'approve')).toBe(true);
    git('config', 'user.email', 'grace@example.com');
    move(hld, 'approved');
    expect(p.get(hld).frontMatter.approved_by).toBe(APPROVER);
  });

  it('keeps the token when a precondition refuses the move', () => {
    p.approve(hld);
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [prd] });
    changeLinks(p.index(), p.get(prd), { adrs: [adr] });
    p.fill(prd);
    move(prd, 'review');
    p.grant(prd, 'approve');
    expect(() => move(prd, 'approved')).toThrow(/before ADR-0001 \(draft\)/);
    expect(hasApproval(p.dir, prd, 'approve')).toBe(true);
    p.approve(adr);
    move(prd, 'approved');
    expect(status(prd)).toBe('approved');
    expect(hasApproval(p.dir, prd, 'approve')).toBe(false);
  });

  it('is needed by no agent move', () => {
    const prd =
      (p.approve(hld), p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] }));
    p.fill(prd);
    move(prd, 'review');
    move(prd, 'draft');
    expect(status(prd)).toBe('draft');
  });
});

describe('links', () => {
  it('adds and removes an ADR that binds a PRD', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    changeLinks(p.index(), p.get(prd), { adrs: [adr] });
    changeLinks(p.index(), p.get(prd), { adrs: [adr] });
    expect(listOf(p.get(prd), 'related_adrs')).toEqual([adr]);
    changeLinks(p.index(), p.get(prd), { adrs: [adr], remove: true });
    expect(listOf(p.get(prd), 'related_adrs')).toEqual([]);
  });

  it('refuses a link of the wrong kind, to nothing, or that leaves no origin', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    expect(() => changeLinks(p.index(), p.get(prd), { adrs: [hld] })).toThrow(/takes ADR/);
    expect(() => changeLinks(p.index(), p.get(prd), { from: ['PRD-0042'] })).toThrow(
      /PRD-0042 does not exist/,
    );
    expect(() => changeLinks(p.index(), p.get(prd), { from: [prd] })).toThrow(/reference itself/);
    expect(() => changeLinks(p.index(), p.get(prd), { from: [hld], remove: true })).toThrow(
      /must derive from at least one/,
    );
    expect(() => changeLinks(p.index(), p.get(hld), { adrs: ['ADR-0001'] })).toThrow(
      /HLD has no related_adrs/,
    );
  });

  it('refuses to relink an ADR in force', () => {
    const hld = p.approvedHld();
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(adr);
    expect(() => changeLinks(p.index(), p.get(adr), { from: [hld] })).toThrow(
      'ADR-0001 is approved: an ADR in force is not edited, only replaced or corrected',
    );
    p.correct(adr);
    expect(() => changeLinks(p.index(), p.get(adr), { from: [hld] })).toThrow(/is amended: an ADR/);
  });
});

/** An approved HLD and one approved PRD of the general type under it. */
function approvedPrd(): { hld: string; prd: string } {
  const hld = p.approvedHld();
  const prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
  p.approve(prd);
  return { hld, prd };
}
const fm = (id: string) => p.get(id).frontMatter;
const ids = (docs: Array<{ id: string }>) => docs.map((d) => d.id);
const nameReplacement = (old: string, by: string) => supersede(p.index(), p.get(old), p.get(by));
const nameCorrection = (corrected: string, by: string) =>
  amend(p.index(), p.get(corrected), p.get(by));
/** A draft filled and in review, ready for the human. */
function reviewed(id: string, name: string): string {
  const by = p.sibling(id, name);
  p.fill(by);
  move(by, 'review');
  return by;
}

describe('superseding', () => {
  it('names the replacement on both without a human, and supersedes the old one on approval', () => {
    const { prd } = approvedPrd();
    const next = p.sibling(prd, 'Opt-in v2');
    nameReplacement(prd, next);
    expect(fm(prd)).toMatchObject({ status: 'approved', superseded_by: next });
    expect(fm(next)).toMatchObject({ status: 'draft', supersedes: [prd] });
    expect(p.read(next)).toMatch(/superseded_by:\nsupersedes:\n {2}- PRD-0001\n---/);
    p.approve(next);
    expect(fm(prd)).toMatchObject({
      status: 'superseded',
      superseded_by: next,
      approved_by: APPROVER,
    });
    expect(fm(next)).toMatchObject({ status: 'approved', supersedes: [prd], superseded_by: null });
    expect(() => nameReplacement(prd, p.sibling(prd, 'Third'))).toThrow(
      'PRD-0001 is superseded; only a document in force (approved or amended) is superseded',
    );
  });

  it('refuses a replacement that no longer waits for approval', () => {
    const { prd } = approvedPrd();
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    expect(() => nameReplacement(prd, other)).toThrow(
      `${other} is approved; a replacement is named before it is approved, so the human's ` +
        'answer covers it',
    );
    p.deprecate(other);
    expect(() => nameReplacement(prd, other)).toThrow(/is deprecated; a replacement is named/);
  });

  it('works for an FDD and an ADR too, and one document may replace several', () => {
    const { hld, prd } = approvedPrd();
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    p.approve(fdd);
    p.replace(fdd);
    expect(status(fdd)).toBe('superseded');
    const adrs = ['Queue', 'Cron'].map((name) => {
      const id = p.create({ kind: 'adr', type: 'lightweight', name, from: [hld] });
      p.approve(id);
      return id;
    });
    const by = p.sibling(adrs[0], 'One scheduler');
    nameReplacement(adrs[1], by);
    nameReplacement(adrs[0], by);
    expect(fm(by).supersedes).toEqual(adrs);
    expect(ids(reachOf(p.index(), p.get(by)).replaces)).toEqual(adrs);
    p.approve(by);
    expect(adrs.map(status)).toEqual(['superseded', 'superseded']);
  });

  it('withdraws a replacement that is not approved, on both, byte for byte', () => {
    const { prd } = approvedPrd();
    const next = p.sibling(prd, 'Opt-in v2');
    const before = [p.read(prd), p.read(next)];
    nameReplacement(prd, next);
    cancelSupersede(p.index(), p.get(prd));
    expect([p.read(prd), p.read(next)]).toEqual(before);
    p.approve(next);
    expect(status(prd)).toBe('approved');
    expect(() => cancelSupersede(p.index(), p.get(prd))).toThrow(
      'PRD-0001 has no replacement waiting for approval',
    );
  });

  it('takes the place of the replacement named before, on both sides', () => {
    const { prd } = approvedPrd();
    const first = p.sibling(prd, 'First try');
    const second = p.sibling(prd, 'Second try');
    nameReplacement(prd, first);
    nameReplacement(prd, second);
    expect(fm(prd).superseded_by).toBe(second);
    expect(fm(first)).not.toHaveProperty('supersedes');
    expect(fm(second).supersedes).toEqual([prd]);
  });

  it('takes two different documents of one replaceable kind', () => {
    const { hld, prd } = approvedPrd();
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    expect(() => nameReplacement(prd, prd)).toThrow('PRD-0001 cannot supersede itself');
    expect(() => nameReplacement(prd, adr)).toThrow(
      'PRD-0001 is replaced by an artifact of its own kind; ADR-0001 is not PRD',
    );
    expect(() => nameReplacement(hld, hld)).toThrow(
      'HLD-0001 cannot be superseded: only a PRD, an FDD or an ADR can',
    );
    expect(() => nameReplacement(adr, p.sibling(adr, 'Other'))).toThrow(
      'ADR-0001 is draft; only a document in force (approved or amended) is superseded',
    );
  });

  it('takes the corrections along, and the corrections of those', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const c2 = p.correct(c1);
    const c3 = p.correct(prd);
    const next = reviewed(prd, 'Opt-in v2');
    nameReplacement(prd, next);
    const reach = reachOf(p.index(), p.get(next));
    expect(ids(reach.replaces)).toEqual([prd]);
    expect(ids(reach.takesAlong)).toEqual([c1, c2, c3]);
    expect(reach.corrects).toEqual([]);
    p.human(next, 'approved');
    for (const id of [prd, c1, c2, c3]) {
      expect(fm(id)).toMatchObject({ status: 'superseded', superseded_by: next });
    }
    // What corrected what stays recorded.
    expect(fm(prd).amended_by).toEqual([c1, c3]);
    expect(fm(c1)).toMatchObject({ amends: prd, amended_by: [c2] });
    expect(fm(next).supersedes).toEqual([prd, c1, c2, c3]);
  });

  it('gives a replaced correction its place, and the corrected document stays amended', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const c2 = p.correct(prd);
    const next = p.sibling(prd, 'Better correction');
    nameReplacement(c1, next);
    expect(ids(reachOf(p.index(), p.get(next)).corrects)).toEqual([prd]);
    p.approve(next);
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [next, c2] });
    expect(fm(next)).toMatchObject({ amends: prd, supersedes: [c1] });
    expect(fm(c1)).toMatchObject({ status: 'superseded', superseded_by: next });
    expect(fm(c1)).not.toHaveProperty('amends');
  });

  it('puts one correction in the place of two, its own place included', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const c2 = p.correct(prd);
    const c3 = p.correct(prd);
    const next = p.sibling(prd, 'One correction');
    nameCorrection(prd, next);
    nameReplacement(c2, next);
    nameReplacement(c3, next);
    p.approve(next);
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [c1, next] });
  });

  it('refuses a replacement that would correct two documents', () => {
    const { prd } = approvedPrd();
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    const c1 = p.correct(prd);
    const c2 = p.correct(other);
    const next = p.sibling(prd, 'Both');
    nameReplacement(c1, next);
    expect(() => nameReplacement(c2, next)).toThrow(
      `${next} cannot replace ${c2}: it would correct both ${prd} and ${other}`,
    );
    expect(() => nameCorrection(other, next)).toThrow(
      `${next} cannot replace ${c1}: it would correct both ${prd} and ${other}`,
    );
    const own = p.sibling(prd, 'Corrects one');
    nameCorrection(prd, own);
    expect(() => nameReplacement(c2, own)).toThrow(/it would correct both/);
  });

  it('does not take out of force what something waiting still corrects or replaces', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const waiting = p.sibling(prd, 'Waiting correction');
    nameCorrection(c1, waiting);
    const next = reviewed(prd, 'Opt-in v2');
    nameReplacement(prd, next);
    expect(() => p.human(next, 'approved')).toThrow(
      `${c1} cannot leave force while ${waiting} waits to correct it: approve it, or run ` +
        `kodi spec amend ${c1} --by ${waiting} --cancel`,
    );
    expect(hasApproval(p.dir, next, 'approve')).toBe(true);
    cancelAmend(p.index(), p.get(c1), p.get(waiting));
    nameReplacement(c1, waiting);
    expect(() => p.human(next, 'approved')).toThrow(
      `${c1} cannot leave force while ${waiting} waits to replace it: approve it, or run ` +
        `kodi spec supersede ${c1} --cancel`,
    );
    expect(status(prd)).toBe('amended');
    cancelSupersede(p.index(), p.get(c1));
    move(next, 'approved');
    expect([prd, c1].map(status)).toEqual(['superseded', 'superseded']);
  });
});

describe('correcting', () => {
  it('names the correction on both without a human, and amends on its approval', () => {
    const { prd } = approvedPrd();
    const c1 = p.sibling(prd, 'Correction');
    nameCorrection(prd, c1);
    expect(fm(prd)).toMatchObject({ status: 'approved', amended_by: [c1] });
    expect(fm(c1)).toMatchObject({ status: 'draft', amends: prd });
    p.approve(c1);
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [c1], approved_by: APPROVER });
    expect(status(c1)).toBe('approved');
    const c2 = p.correct(prd);
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [c1, c2] });
    expect(ids(correctionsOf(p.index(), p.get(prd)))).toEqual([c1, c2]);
  });

  it('withdraws a correction that is not approved, on both, byte for byte', () => {
    const { prd } = approvedPrd();
    const c1 = p.sibling(prd, 'Correction');
    const before = [p.read(prd), p.read(c1)];
    nameCorrection(prd, c1);
    cancelAmend(p.index(), p.get(prd), p.get(c1));
    expect([p.read(prd), p.read(c1)]).toEqual(before);
    const refusal = `${c1} is not a correction of ${prd} waiting for approval`;
    expect(() => cancelAmend(p.index(), p.get(prd), p.get(c1))).toThrow(refusal);
    nameCorrection(prd, c1);
    p.approve(c1);
    expect(() => cancelAmend(p.index(), p.get(prd), p.get(c1))).toThrow(refusal);
  });

  it('keeps its links when it goes back to draft', () => {
    const { prd } = approvedPrd();
    const c1 = reviewed(prd, 'Correction');
    nameCorrection(prd, c1);
    move(c1, 'draft');
    expect(fm(c1).amends).toBe(prd);
  });

  it('has one target, of its kind, in force, and is not also its replacement', () => {
    const { hld, prd } = approvedPrd();
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    const c1 = p.sibling(prd, 'Correction');
    nameCorrection(prd, c1);
    expect(() => nameCorrection(other, c1)).toThrow(
      `${c1} already corrects ${prd}; a correction has one target. Withdraw it first: ` +
        `kodi spec amend ${prd} --by ${c1} --cancel`,
    );
    expect(() => nameReplacement(prd, c1)).toThrow(
      `${c1} is named to correct ${prd}; it cannot also replace it`,
    );
    const next = p.sibling(prd, 'Replacement');
    nameReplacement(prd, next);
    expect(() => nameCorrection(prd, next)).toThrow(
      `${next} is named to replace ${prd}; it cannot also correct it`,
    );
    expect(() => nameCorrection(prd, prd)).toThrow(`${prd} cannot correct itself`);
    expect(() => nameCorrection(prd, other)).toThrow(
      `${other} is approved; a correction is named before it is approved`,
    );
    expect(() => nameCorrection(c1, next)).toThrow(
      `${c1} is draft; only a document in force (approved or amended) is corrected`,
    );
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    expect(() => nameCorrection(prd, adr)).toThrow(/is corrected by an artifact of its own kind/);
    expect(() => nameCorrection(hld, hld)).toThrow(
      'HLD-0001 cannot be corrected: only a PRD, an FDD or an ADR can',
    );
  });
});

describe('deprecating', () => {
  const ask = (id: string, reason = 'Nobody used it') => deprecate(p.index(), p.get(id), reason);

  it('needs the approval token of the same reason, and consumes it', () => {
    const { prd } = approvedPrd();
    expect(() => ask(prd)).toThrow(
      /PRD-0001 needs the human's "Approve" on the approval question \(deprecate\)/,
    );
    p.grant(prd, 'approve');
    expect(() => ask(prd)).toThrow(/needs the human's/);
    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Too expensive');
    expect(() => ask(prd)).toThrow(/the reason is not the one the human approved for PRD-0001/);
    expect(hasApproval(p.dir, prd, 'deprecate')).toBe(false);
    expect(status(prd)).toBe('approved');

    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Nobody used it');
    ask(prd, '  Nobody used it ');
    expect(fm(prd)).toMatchObject({
      status: 'deprecated',
      deprecated_reason: 'Nobody used it',
      superseded_by: null,
      approved_by: APPROVER,
    });
    expect(hasApproval(p.dir, prd, 'deprecate')).toBe(false);
    expect(() => ask(prd)).toThrow('PRD-0001 is already deprecated: Nobody used it');
  });

  it('refuses a reason that is not one line of 1 to 300 characters, and keeps the token', () => {
    const { prd } = approvedPrd();
    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Nobody used it');
    for (const reason of ['', '   ', 'One\nTwo', 'x'.repeat(301)]) {
      expect(() => ask(prd, reason)).toThrow(
        'deprecate needs --reason "<why it stopped being true>", one line of at most 300 characters',
      );
    }
    expect(hasApproval(p.dir, prd, 'deprecate')).toBe(true);
    expect(p.deprecate(prd, 'x'.repeat(300)).document.id).toBe(prd);
  });

  it('refuses an HLD, a document not in force and a superseded one', () => {
    const { hld, prd } = approvedPrd();
    expect(() => ask(hld)).toThrow(
      'HLD-0001 cannot be deprecated: only a PRD, an FDD or an ADR can',
    );
    const next = p.sibling(prd, 'Later');
    expect(() => ask(next)).toThrow(`${next} is draft; only a document in force is deprecated`);
    p.replace(prd);
    expect(() => ask(prd)).toThrow('PRD-0001 is superseded; only a document in force');
  });

  it('takes its corrections along, for the same reason', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const c2 = p.correct(c1);
    expect(ids(reachOf(p.index(), p.get(prd)).takesAlong)).toEqual([c1, c2]);
    const done = p.deprecate(prd, 'Nobody used it');
    expect(ids(done.along)).toEqual([c1, c2]);
    for (const id of [prd, c1, c2]) {
      expect(fm(id)).toMatchObject({ status: 'deprecated', deprecated_reason: 'Nobody used it' });
    }
    expect(fm(c1).amends).toBe(prd);
    expect(fm(prd).amended_by).toEqual([c1]);
  });

  it('leaves the document it corrected, which is approved again when none is left', () => {
    const { prd } = approvedPrd();
    const approver = fm(prd).approved_at;
    const c1 = p.correct(prd);
    const c2 = p.correct(prd);
    expect(p.deprecate(c1).corrected?.id).toBe(prd);
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [c2] });
    expect(fm(c1)).not.toHaveProperty('amends');
    const waiting = p.sibling(prd, 'Waiting');
    nameCorrection(prd, waiting);
    p.deprecate(c2);
    expect(fm(prd)).toMatchObject({
      status: 'approved',
      amended_by: [waiting],
      approved_at: approver,
    });
    cancelAmend(p.index(), p.get(prd), p.get(waiting));
    expect(fm(prd)).not.toHaveProperty('amended_by');
  });

  it('refuses while something waits to correct or replace it, and keeps the token', () => {
    const { prd } = approvedPrd();
    const waiting = p.sibling(prd, 'Waiting');
    nameCorrection(prd, waiting);
    expect(() => p.deprecate(prd)).toThrow(/cannot leave force while PRD-0002 waits to correct it/);
    cancelAmend(p.index(), p.get(prd), p.get(waiting));
    nameReplacement(prd, waiting);
    expect(() => p.deprecate(prd)).toThrow(/cannot leave force while PRD-0002 waits to replace it/);
    expect(hasApproval(p.dir, prd, 'deprecate')).toBe(true);
    expect(status(prd)).toBe('approved');
  });

  it('lists what derives from it and is still in force, and changes none of it', () => {
    const { prd } = approvedPrd();
    const c1 = p.correct(prd);
    const child = p.create({ kind: 'prd', type: 'general', name: 'Child', from: [c1] });
    p.approve(child);
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [fdd] });
    p.approve(adr);
    expect(ids(p.deprecate(prd).stillInForce)).toEqual([child, adr]);
    expect([child, adr, fdd].map(status)).toEqual(['approved', 'approved', 'draft']);
  });

  it('only records the reason of one already deprecated without any', () => {
    const { prd } = approvedPrd();
    const old = p.read(prd).replace('status: approved', 'status: deprecated');
    p.write(prd, old);
    expect(() => ask(prd)).toThrow(/needs the human's/);
    p.deprecate(prd, 'Nobody used it');
    expect(p.read(prd)).toBe(
      old.replace('superseded_by:\n', 'superseded_by:\ndeprecated_reason: Nobody used it\n'),
    );
  });
});

describe('a step that changes several documents', () => {
  /** A rename that fails once it reaches `name`, and every time after when `always`. */
  const failingAt = (id: string, always = false) => {
    let failed = false;
    return (from: string, to: string) => {
      const hit = to === p.get(id).path;
      if (hit || (failed && always)) {
        failed = true;
        throw new Error('disk full');
      }
      renameSync(from, to);
    };
  };
  const files = () => p.index().all.map((a) => p.read(a.id));
  const leftovers = (id: string) =>
    readdirSync(dirname(p.get(id).path)).filter((f) => f.endsWith('.tmp'));
  let prd: string;
  let c1: string;
  let next: string;
  beforeEach(() => {
    ({ prd } = approvedPrd());
    c1 = p.correct(prd);
    next = reviewed(prd, 'Opt-in v2');
    nameReplacement(prd, next);
    p.grant(next, 'approve');
  });

  it('puts everything back when one write fails, keeps the token, and runs again', () => {
    const before = files();
    const approve = (rename?: (from: string, to: string) => void) =>
      setStatus(p.index(), p.get(next), 'approved', { rename });
    expect(() => approve(failingAt(next))).toThrow(
      new RegExp(
        `${next} was not changed: could not write docs/hld/.*${basename(p.get(next).path)} ` +
          '\\(disk full\\). Every document was left as it was; run this command again.',
      ),
    );
    expect(files()).toEqual(before);
    expect(leftovers(prd)).toEqual([]);
    expect(hasApproval(p.dir, next, 'approve')).toBe(true);
    approve();
    expect([prd, c1, next].map(status)).toEqual(['superseded', 'superseded', 'approved']);
  });

  it('names the files it could not put back', () => {
    expect(() =>
      setStatus(p.index(), p.get(next), 'approved', { rename: failingAt(next, true) }),
    ).toThrow(/^could not restore .*prd-0001-.*\.md, .*prd-0002-.*\.md: check them with git diff/);
  });

  /** Run `step` and stop it, as a crash would, right before it writes the file of `id`. */
  function crashBefore(id: string, step: (rename: (from: string, to: string) => void) => void) {
    const written = new Map<string, string>();
    try {
      step((from, to) => {
        if (to === p.get(id).path) {
          for (const a of p.index().all) written.set(a.id, p.read(a.id));
        }
        if (written.size) throw new Error('crash');
        renameSync(from, to);
      });
    } catch {
      // the files are put back below as the crash left them
    }
    for (const [at, text] of written) p.write(at, text);
  }

  it('is completed by the same command after a crash between two writes', () => {
    const shown = reachOf(p.index(), p.get(next));
    for (const id of [prd, next]) {
      crashBefore(id, (rename) => setStatus(p.index(), p.get(next), 'approved', { rename }));
      const reach = reachOf(p.index(), p.get(next));
      expect(ids(reach.replaces)).toEqual(ids(shown.replaces));
      expect(ids(reach.takesAlong)).toEqual(ids(shown.takesAlong));
    }
    expect([prd, c1, next].map(status)).toEqual(['superseded', 'superseded', 'review']);
    move(next, 'approved');
    expect(status(next)).toBe('approved');
    expect(fm(next).supersedes).toEqual([prd, c1]);
  });

  it('still knows what a replaced correction corrected after a crash', () => {
    cancelSupersede(p.index(), p.get(prd));
    nameReplacement(c1, next);
    p.grant(next, 'approve');
    for (const id of [prd, next]) {
      crashBefore(id, (rename) => setStatus(p.index(), p.get(next), 'approved', { rename }));
      expect(ids(reachOf(p.index(), p.get(next)).corrects)).toEqual([prd]);
    }
    move(next, 'approved');
    expect(fm(prd)).toMatchObject({ status: 'amended', amended_by: [next] });
    expect(fm(next).amends).toBe(prd);
  });

  it('completes a deprecation the same way', () => {
    cancelSupersede(p.index(), p.get(prd));
    grantApproval(p.dir, prd, 'deprecate', new Date(), 'Dropped');
    crashBefore(prd, (rename) => deprecate(p.index(), p.get(prd), 'Dropped', { rename }));
    expect([prd, c1].map(status)).toEqual(['amended', 'deprecated']);
    expect(ids(reachOf(p.index(), p.get(prd)).takesAlong)).toEqual([c1]);
    expect(ids(deprecate(p.index(), p.get(prd), 'Dropped').along)).toEqual([c1]);
    expect(status(prd)).toBe('deprecated');
  });
});

describe('documents an earlier kodi wrote', () => {
  it('keeps working on them, and writes both sides of what it touches', () => {
    const { prd } = approvedPrd();
    const second = p.sibling(prd, 'Other');
    p.approve(second);
    const next = reviewed(prd, 'Opt-in v2');
    nameReplacement(prd, next);
    // The replacement as it was before it recorded what it replaces.
    p.write(next, p.read(next).replace(/supersedes:\n.*\n/, ''));
    nameReplacement(second, next);
    expect(p.get(next).stored.supersedes).toEqual([prd, second]);

    p.write(next, p.read(next).replace(/supersedes:\n.*\n.*\n/, ''));
    expect(ids(reachOf(p.index(), p.get(next)).replaces)).toEqual([prd, second]);
    p.human(next, 'approved');
    expect(p.get(next).stored).toMatchObject({ status: 'approved', supersedes: [prd, second] });
  });

  it('never turns deprecated into superseded on the way', () => {
    const { hld, prd } = approvedPrd();
    p.replace(prd);
    p.write(prd, p.read(prd).replace('status: superseded', 'status: deprecated'));
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    changeLinks(p.index(), p.get(prd), { adrs: [adr] });
    expect(p.get(prd).stored).toMatchObject({ status: 'deprecated', related_adrs: [adr] });
    expect(status(prd)).toBe('superseded');
  });
});

describe('ready for tickets', () => {
  let hld: string;
  let prd: string;
  let fdd: string;
  let adr: string;
  beforeEach(() => {
    hld = p.approvedHld();
    prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [fdd] });
  });
  const check = () => readiness(p.index(), p.get(hld));
  const blocking = () =>
    Object.fromEntries(check().artifacts.map((a) => [a.id, a.blocking.join('; ')]));

  it('walks the chain through every artifact and fails on what is not approved', () => {
    expect(check().artifacts.map((a) => a.id)).toEqual([hld, prd, fdd, adr]);
    expect(check().ready).toBe(false);
    expect(blocking()).toEqual({
      [hld]: '',
      [prd]: '',
      [fdd]: 'draft, not approved',
      [adr]: 'draft, not approved',
    });
  });

  it('passes when the HLD and everything derived from it is approved with no open question', () => {
    p.approve(adr);
    p.approve(fdd);
    expect(check().ready).toBe(true);
  });

  it('fails on an open question, even in an approved artifact', () => {
    p.approve(adr);
    p.approve(fdd);
    p.write(prd, p.read(prd).replace('| 1 |  |  |  |', '| 1 | Which channels? | Ada |  |'));
    expect(check().ready).toBe(false);
    expect(blocking()[prd]).toMatch(/1 open question; open_questions out of sync/);
  });

  const leftOut = () =>
    Object.fromEntries(
      check().artifacts.flatMap((a) => (a.left_out === undefined ? [] : [[a.id, a.left_out]])),
    );

  it('accepts an amended artifact', () => {
    p.approve(adr);
    p.approve(fdd);
    p.correct(prd);
    expect(check().ready).toBe(true);
    expect(leftOut()).toEqual({});
  });

  it('leaves out what was deprecated, and what was replaced by something in force', () => {
    p.approve(adr);
    p.approve(fdd);
    const second = p.replace(adr);
    const third = p.replace(second);
    expect(check().ready).toBe(true);
    expect(leftOut()).toEqual({
      [adr]: `superseded by ${second}, then by ${third}`,
      [second]: `superseded by ${third}`,
    });
    p.deprecate(third, 'No queue is left');
    expect(check().ready).toBe(true);
    expect(leftOut()).toEqual({
      [adr]: `superseded by ${second}, then by ${third}, which is deprecated`,
      [second]: `superseded by ${third}, which is deprecated`,
      [third]: 'deprecated: No queue is left',
    });
  });

  it('blocks on a superseded artifact whose replacements end in nothing in force', () => {
    p.approve(adr);
    p.approve(fdd);
    const by = p.replace(adr);
    p.write(by, p.read(by).replace('status: approved', 'status: review'));
    expect(blocking()[adr]).toBe(`superseded by ${by}, which is review`);
    p.write(adr, p.read(adr).replace(/superseded_by: .*/, 'superseded_by: ADR-0099'));
    expect(blocking()[adr]).toBe('superseded by ADR-0099, whose replacements lead nowhere');
  });

  it('reads a replacement an earlier kodi recorded as deprecated', () => {
    p.approve(adr);
    p.approve(fdd);
    const by = p.replace(adr);
    p.write(adr, p.read(adr).replace('status: superseded', 'status: deprecated'));
    expect(check().ready).toBe(true);
    expect(leftOut()).toEqual({ [adr]: `superseded by ${by}` });
  });

  it('fails while the HLD is reopened', () => {
    p.approve(adr);
    p.approve(fdd);
    p.human(hld, 'draft');
    expect(blocking()[hld]).toBe('draft, not approved');
  });

  it('is asked of an HLD', () => {
    expect(() => readiness(p.index(), p.get(prd))).toThrow(/PRD-0001 is not an HLD/);
  });
});

describe('helpers', () => {
  it('makes a slug from a name', () => {
    expect(slugify('Notificações — opt-in (v2)!')).toBe('notificacoes-opt-in-v2');
    expect(slugify('x'.repeat(80))).toHaveLength(60);
  });

  it('writes the creation time on the local clock with its offset', () => {
    expect(formatCreated(new Date(2026, 11, 27, 14, 30))).toMatch(
      /^2026-12-27 14:30 \(UTC[+-]\d{2}:\d{2}\)$/,
    );
  });
});
