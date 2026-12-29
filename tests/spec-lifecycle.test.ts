import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listOf, statusOf } from '../src/spec/artifacts.js';
import { currentDerivedRows } from '../src/spec/chain.js';
import {
  changeLinks,
  formatCreated,
  readiness,
  setStatus,
  slugify,
  supersede,
  cancelSupersede,
} from '../src/spec/lifecycle.js';
import { hasComment } from '../src/templates/markdown.js';
import { AGENT, AUTHOR, HUMAN, specProject } from './helpers/spec-project.js';

let p: ReturnType<typeof specProject>;
beforeEach(() => {
  p = specProject();
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

const status = (id: string) => statusOf(p.get(id));
const move = (id: string, to: string, proof = AGENT) => setStatus(p.index(), p.get(id), to, proof);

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

  it('refuses an FDD until its PRD is approved', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    expect(() => p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] })).toThrow(
      /PRD-0001 is draft; an FDD needs its PRD approved/,
    );
    p.approve(prd);
    const fdd = p.create({ kind: 'fdd', type: 'integration', name: 'SMS gateway', from: [prd] });
    expect(p.get(fdd).path).toContain(join('fdds', 'fdd-0001-sms-gateway.md'));
  });

  it('blocks new derived documents while an approved HLD is reopened, and keeps the old ones', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    move(hld, 'draft', HUMAN);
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
    expect(() => move(hld, 'approved')).toThrow(/only a human moves HLD-0001 to approved/);
    expect(() => move(hld, 'approved', { human: true, env: {} })).toThrow(/KODI_HUMAN=1/);
    expect(() => move(hld, 'approved', { human: false, env: { KODI_HUMAN: '1' } })).toThrow(
      /--human/,
    );
    move(hld, 'approved', HUMAN);
    expect(status(hld)).toBe('approved');
  });

  it('has no review', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    p.fill(hld);
    expect(() => move(hld, 'review')).toThrow(/cannot move to "review".*can move to: approved/);
  });

  it('cannot be approved with an open question, or unfilled', () => {
    const hld = p.create({ kind: 'hld', type: 'feature', name: 'Notifications' });
    expect(() => move(hld, 'approved', HUMAN)).toThrow(/HLD-0001 cannot move to approved/);
    p.fill(hld, { openQuestions: [{ question: 'Which channels?', owner: 'Ada', due: '' }] });
    expect(p.get(hld).frontMatter.open_questions).toBe(1);
    expect(() => move(hld, 'approved', HUMAN)).toThrow(/OQ-01/);
    expect(status(hld)).toBe('draft');
  });

  it('is reopened by a human only', () => {
    const hld = p.approvedHld();
    expect(() => move(hld, 'draft')).toThrow(/only a human/);
    move(hld, 'draft', HUMAN);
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
    expect(() => move(prd, 'approved', HUMAN)).toThrow(/is draft and cannot move to "approved"/);
    move(prd, 'review');
    expect(() => move(prd, 'approved')).toThrow(/only a human moves PRD-0001 to approved/);
    move(prd, 'approved', HUMAN);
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
    expect(() => move(prd, 'approved', HUMAN)).toThrow(
      /PRD-0001 cannot be approved before ADR-0001 \(draft\)/,
    );
    p.approve(adr);
    move(prd, 'approved', HUMAN);
    expect(status(prd)).toBe('approved');
  });

  it('cannot be approved with a TBD left', () => {
    p.fill(prd, { usersAndUseCases: [{ user: 'Admin', need: 'TBD', useCase: 'Set it' }] });
    move(prd, 'review');
    expect(() => move(prd, 'approved', HUMAN)).toThrow(/SEC-04.*TBD/s);
  });

  it('is deprecated only when its replacement is approved, and that is final', () => {
    p.fill(prd);
    move(prd, 'review');
    move(prd, 'approved', HUMAN);
    expect(() => move(prd, 'deprecated')).toThrow(
      /becomes deprecated when the artifact that replaces it is approved.*kodi spec supersede PRD-0001 --by/,
    );
    const by = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in v2', from: [hld] });
    expect(supersede(p.index(), p.get(prd), p.get(by)).deprecated).toBe(false);
    expect(p.get(prd).frontMatter).toMatchObject({ status: 'approved', superseded_by: by });
    p.fill(by);
    move(by, 'review');
    expect(status(prd)).toBe('approved');
    move(by, 'approved', HUMAN);
    expect(p.get(prd).frontMatter).toMatchObject({ status: 'deprecated', superseded_by: by });
    for (const to of ['draft', 'review', 'approved']) {
      expect(() => move(prd, to, HUMAN)).toThrow(/deprecated is final/);
    }
  });

  it('holds an FDD until the PRD it derives from and its ADRs are approved', () => {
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
    expect(() => move(fdd, 'approved', HUMAN)).toThrow(/before ADR-0001 \(draft\)/);
    p.approve(adr);
    p.deprecate(prd);
    expect(() => move(fdd, 'approved', HUMAN)).toThrow(/before PRD-0001 \(deprecated\)/);
  });

  it('refuses a status that does not exist', () => {
    expect(() => move(prd, 'accepted')).toThrow(/cannot move to "accepted"/);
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

  it('refuses to relink an approved ADR', () => {
    const hld = p.approvedHld();
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(adr);
    expect(() => changeLinks(p.index(), p.get(adr), { from: [hld] })).toThrow(
      /an approved ADR is not edited/,
    );
  });
});

describe('superseding', () => {
  it('names the replacement without a human, and deprecates the old one on its approval', () => {
    const hld = p.approvedHld();
    const old = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    const next = p.create({ kind: 'adr', type: 'full', name: 'Broker', from: [hld] });
    p.approve(old);
    const named = supersede(p.index(), p.get(old), p.get(next));
    expect(named.deprecated).toBe(false);
    expect(p.get(old).frontMatter).toMatchObject({ status: 'approved', superseded_by: next });
    p.approve(next);
    expect(p.get(old).frontMatter).toMatchObject({ status: 'deprecated', superseded_by: next });
    expect(() => supersede(p.index(), p.get(old), p.get(next))).toThrow(
      /only an approved artifact is superseded/,
    );
  });

  it('deprecates at once when the replacement is already approved', () => {
    const hld = p.approvedHld();
    const old = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    const next = p.create({ kind: 'prd', type: 'general', name: 'Opt-in v2', from: [hld] });
    p.approve(old);
    p.approve(next);
    expect(supersede(p.index(), p.get(old), p.get(next)).deprecated).toBe(true);
    expect(p.get(old).frontMatter).toMatchObject({ status: 'deprecated', superseded_by: next });
  });

  it('records the replacement of a PRD and of an FDD in their front matter', () => {
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    expect(p.get(prd).frontMatter.superseded_by).toBeNull();
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    p.approve(fdd);
    const newFdd = p.deprecate(fdd);
    expect(p.get(fdd).frontMatter).toMatchObject({ status: 'deprecated', superseded_by: newFdd });
    expect(p.read(fdd)).toMatch(/related_adrs: \[\]\nsuperseded_by: FDD-0002\n---/);
    const newPrd = p.deprecate(prd);
    expect(p.get(prd).frontMatter.superseded_by).toBe(newPrd);
    expect(p.get(newPrd).frontMatter.superseded_by).toBeNull();
  });

  it('withdraws a replacement that is not approved, leaving the old one as it was', () => {
    const hld = p.approvedHld();
    const old = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.approve(old);
    p.approve(adr);
    const before = p.read(old);
    const next = p.create({ kind: 'prd', type: 'general', name: 'Opt-in v2', from: [hld] });
    supersede(p.index(), p.get(old), p.get(next));
    cancelSupersede(p.index(), p.get(old));
    expect(p.read(old)).toBe(before);
    p.approve(next);
    expect(status(old)).toBe('approved');
    const nextAdr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue v2', from: [hld] });
    supersede(p.index(), p.get(adr), p.get(nextAdr));
    cancelSupersede(p.index(), p.get(adr));
    expect(p.get(adr).frontMatter.superseded_by).toBeNull();
    expect(() => cancelSupersede(p.index(), p.get(adr))).toThrow(/no replacement waiting/);
  });

  it('takes two different artifacts of one replaceable kind, the new one not deprecated', () => {
    const hld = p.approvedHld();
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    const prd = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [hld] });
    p.approve(adr);
    p.approve(prd);
    expect(() => supersede(p.index(), p.get(adr), p.get(adr))).toThrow(/itself/);
    expect(() => supersede(p.index(), p.get(adr), p.get(prd))).toThrow(
      /ADR-0001 is replaced by an artifact of its own kind; PRD-0001 is not ADR/,
    );
    expect(() => supersede(p.index(), p.get(hld), p.get(hld))).toThrow(
      /only a PRD, an FDD or an ADR can/,
    );
    const draft = p.create({ kind: 'adr', type: 'lightweight', name: 'Draft', from: [hld] });
    expect(() => supersede(p.index(), p.get(draft), p.get(adr))).toThrow(
      /ADR-0002 is draft; only an approved artifact is superseded/,
    );
    p.deprecate(adr);
    const other = p.create({ kind: 'adr', type: 'lightweight', name: 'Other', from: [hld] });
    p.approve(other);
    expect(() => supersede(p.index(), p.get(other), p.get(adr))).toThrow(
      /ADR-0001 is deprecated; it cannot replace anything/,
    );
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

  it('fails on a deprecated artifact in the chain', () => {
    p.approve(adr);
    p.approve(fdd);
    p.deprecate(adr);
    expect(check().ready).toBe(false);
    expect(blocking()[adr]).toMatch(/deprecated: something went wrong/);
  });

  it('fails while the HLD is reopened', () => {
    p.approve(adr);
    p.approve(fdd);
    setStatus(p.index(), p.get(hld), 'draft', HUMAN);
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
