import { rmSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listOf } from '../src/spec/artifacts.js';
import { fixArtifact, lintArtifact } from '../src/spec/lint.js';
import { APPROVER, specProject } from './helpers/spec-project.js';

let p: ReturnType<typeof specProject>;
let hld: string;
let prd: string;
beforeEach(() => {
  p = specProject();
  hld = p.approvedHld();
  prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

const lint = (id: string, as?: string) => lintArtifact(p.index(), p.get(id), { as });
const rules = (id: string, as?: string) => lint(id, as).map((f) => `${f.rule}:${f.severity}`);
const edit = (id: string, from: string | RegExp, to: string) =>
  p.write(id, p.read(id).replace(from, to));

describe('a document as scaffolded', () => {
  it('is a clean draft', () => {
    expect(lint(prd)).toEqual([]);
    const fresh = p.create({ kind: 'hld', type: 'module', name: 'Billing' });
    expect(lint(fresh)).toEqual([]);
  });

  it('is not ready to leave draft: skeleton and sections are empty', () => {
    const found = rules(prd, 'review');
    expect(found).toContain('SEC-02:error');
    expect(found).toContain('SEC-03:error');
  });

  it('is clean for review once filled', () => {
    p.fill(prd);
    expect(lint(prd, 'review')).toEqual([]);
    expect(lint(prd, 'approved')).toEqual([]);
  });
});

describe('front matter rules', () => {
  it('FM-01: the block must be there and be YAML', () => {
    edit(prd, /^---\n/, '');
    expect(rules(prd)).toEqual(['FM-01:error']);
  });

  it('FM-02: exactly the fields of the contract, in order', () => {
    edit(prd, 'artifact: prd\n', 'artifact: prd\nowner: someone\n');
    expect(rules(prd)).toContain('FM-02:error');
  });

  it('FM-03 and FM-04: id and slug match the file name', () => {
    edit(prd, 'id: PRD-0001', 'id: PRD-0007');
    edit(prd, 'slug: opt-in', 'slug: other');
    expect(rules(prd)).toEqual(expect.arrayContaining(['FM-03:error', 'FM-04:error']));
  });

  it('FM-05: artifact, type and status hold allowed values', () => {
    edit(prd, 'status: draft', 'status: accepted');
    expect(rules(prd)).toContain('FM-05:error');
    edit(prd, 'type: feature', 'type: story');
    expect(lint(prd).map((f) => f.message)).toEqual(['type "story" is not a type of PRD']);
  });

  it('FM-06: author and created keep their formats', () => {
    edit(prd, /author: .*/, 'author: nobody');
    edit(prd, /created: .*/, 'created: yesterday');
    expect(rules(prd).filter((r) => r.startsWith('FM-06'))).toHaveLength(2);
  });

  it('FM-07: the approver is accepted from the approval on, and absent before', () => {
    const approver =
      'approved_by: Grace Hopper <grace@example.com>\napproved_at: 2026-12-27 14:30 (UTC-03:00)\n';
    edit(prd, /(created: .*\n)/, `$1${approver}`);
    expect(rules(prd)).toEqual(['FM-07:error']);
    expect(rules(prd, 'review')).toContain('FM-07:error');
    expect(lint(prd).find((f) => f.rule === 'FM-07')?.message).toMatch(
      /a draft document has no approver/,
    );

    edit(prd, approver, '');
    p.approve(prd);
    expect(p.get(prd).frontMatter.approved_by).toBe(APPROVER);
    expect(lint(prd)).toEqual([]);
    const correction = p.correct(prd);
    expect(p.get(prd).frontMatter).toMatchObject({ status: 'amended', approved_by: APPROVER });
    expect(lint(prd)).toEqual([]);
    p.deprecate(correction);
    expect(p.get(correction).frontMatter).toMatchObject({
      status: 'deprecated',
      approved_by: APPROVER,
    });
    expect(lint(correction)).toEqual([]);
    p.replace(prd);
    expect(p.get(prd).frontMatter).toMatchObject({ status: 'superseded', approved_by: APPROVER });
    expect(lint(prd)).toEqual([]);

    // An approved document without them is still clean.
    edit(prd, /approved_by: .*\napproved_at: .*\n/, '');
    expect(lint(prd)).toEqual([]);
  });

  it('FM-07 and FM-06: the approver and its date come together, in their formats', () => {
    p.approve(prd);
    edit(prd, /approved_at: .*\n/, '');
    expect(rules(prd)).toEqual(['FM-07:error']);
    edit(prd, /(approved_by: .*\n)/, '$1approved_at: yesterday\n');
    edit(prd, /approved_by: .*/, 'approved_by: someone');
    expect(rules(prd).filter((r) => r.startsWith('FM-06'))).toHaveLength(2);
  });

  it('REF-01 and REF-02: links resolve, to the right kind, once', () => {
    edit(
      prd,
      'derived_from:\n  - HLD-0001',
      'derived_from:\n  - HLD-0001\n  - HLD-0001\n  - PRD-0099',
    );
    const found = lint(prd);
    expect(found.map((f) => f.rule)).toEqual(expect.arrayContaining(['REF-01', 'REF-02']));
    expect(found.find((f) => f.rule === 'REF-01')?.message).toBe(
      'derived_from: PRD-0099 does not exist',
    );
  });

  it('PRD-01: a PRD derives from something', () => {
    edit(prd, 'derived_from:\n  - HLD-0001', 'derived_from: []');
    expect(rules(prd)).toContain('PRD-01:error');
  });
});

describe('section rules', () => {
  it('SEC-01: the sections are the ones of the template, in order', () => {
    edit(prd, '## 4. Users and Use Cases', '## 4. Personas');
    const found = lint(prd).find((f) => f.rule === 'SEC-01');
    expect(found?.message).toContain('4. Personas');
    expect(found?.message).toContain('4. Users and Use Cases');
  });

  it('SEC-05: a table keeps the columns of the template', () => {
    edit(
      prd,
      '| User / Persona | Need | Use case |\n|---|---|---|\n|  |  |  |',
      '| User |\n|---|\n|  |',
    );
    expect(lint(prd).find((f) => f.rule === 'SEC-05')?.message).toMatch(
      /Users and Use Cases: the table has 1 columns/,
    );
  });

  it('SEC-04: no HTML comment at any status; no placeholder or TBD once approved', () => {
    edit(prd, '## Skeleton', '<!-- note -->\n\n## Skeleton');
    expect(rules(prd)).toEqual(['SEC-04:error']);
    p.fill(prd, { usersAndUseCases: [{ user: '{persona}', need: 'TBD', useCase: 'x' }] });
    expect(lint(prd, 'review')).toEqual([]);
    expect(lint(prd, 'approved').map((f) => f.message)).toEqual([
      'a placeholder is left: {persona}',
      'a "TBD" is left',
    ]);
  });

  it('SEC-04: binds an amended document as an approved one', () => {
    p.fill(prd, { usersAndUseCases: [{ user: 'Admin', need: 'TBD', useCase: 'x' }] });
    expect(rules(prd, 'amended')).toContain('SEC-04:error');
  });

  it('SEC-03: an empty section must say N/A and why', () => {
    p.fill(prd, { dependencies: [] });
    expect(lint(prd, 'review').map((f) => `${f.rule} ${f.message}`)).toEqual([
      'SEC-03 Dependencies: the section is empty; write its content, or N/A and why',
    ]);
    p.fill(prd, { dependencies: { notApplicable: 'stands alone' } });
    expect(lint(prd, 'review')).toEqual([]);
  });

  it('names the cell a type rule refuses', () => {
    p.fill(prd, {
      requirements: {
        functional: [{ id: 'FR-01', requirement: 'Opt in', priority: 'Urgent' }],
        nonFunctional: [],
      },
    });
    const found = lint(prd, 'review').find((f) => f.rule === 'PRD-03');
    expect(found?.message).toMatch(/^Requirements › functional › row 1 › priority: Invalid enum/);
  });

  it('PRD-02: requirement IDs are unique', () => {
    p.fill(prd, {
      requirements: {
        functional: [
          { id: 'FR-01', requirement: 'One', priority: 'Must' },
          { id: 'FR-01', requirement: 'Two', priority: 'Must' },
        ],
        nonFunctional: [],
      },
    });
    expect(rules(prd)).toContain('PRD-02:error');
  });

  it('PRD-05: every user story has an acceptance criterion', () => {
    p.fill(prd, {
      userStoriesAndAcceptanceCriteria: [
        { id: 'US-01', asA: 'user', iWant: 'opt in', soThat: 'quiet', acceptanceCriteria: [] },
      ],
    });
    expect(rules(prd, 'review')).toContain('PRD-05:error');
  });

  it('PRD-04: a success metric without a baseline is a warning', () => {
    edit(
      prd,
      '| Metric | Baseline | Target | How it is measured |\n|---|---|---|---|\n|  |  |  |  |',
      '| Metric | Baseline | Target | How it is measured |\n|---|---|---|---|\n| Opt-ins |  | 40% | Events |',
    );
    expect(rules(prd)).toEqual(['PRD-04:warning']);
  });
});

describe('open questions', () => {
  const ask = () => {
    const [head, questions] = p.read(prd).split('## 14. Open Questions');
    p.write(
      prd,
      `${head}## 14. Open Questions${questions.replace('| 1 |  |  |  |', '| 1 | Per channel? | Ada |  |\n| 2 |  |  |  |')}`,
    );
  };

  it('OQ-02: the count in the front matter follows the table, and --fix rewrites only it', () => {
    ask();
    expect(lint(prd).map((f) => f.message)).toEqual([
      'open_questions is 0 but Open Questions has 1 filled row: run kodi spec lint PRD-0001 --fix',
    ]);
    const before = p.read(prd);
    expect(fixArtifact(p.index(), p.get(prd))).toEqual(['open_questions: 1']);
    expect(p.read(prd)).toBe(before.replace('open_questions: 0', 'open_questions: 1'));
    expect(lint(prd)).toEqual([]);
    expect(fixArtifact(p.index(), p.get(prd))).toEqual([]);
  });

  it('OQ-01: an open question holds the document in draft', () => {
    p.fill(prd, { openQuestions: [{ question: 'Per channel?', owner: 'Ada', due: '' }] });
    expect(lint(prd)).toEqual([]);
    expect(rules(prd, 'review')).toEqual(['OQ-01:error']);
  });
});

describe('superseded_by', () => {
  it('PRD-08: names an existing PRD other than itself, in force or superseded only', () => {
    p.approve(prd);
    const own = () =>
      lint(prd)
        .filter((f) => f.rule === 'PRD-08')
        .map((f) => f.message);
    edit(prd, /superseded_by:.*/, `superseded_by: ${hld}`);
    expect(own()).toEqual(['superseded_by: HLD-0001 is not an existing PRD']);
    edit(prd, /superseded_by:.*/, 'superseded_by: PRD-0001');
    expect(own()).toEqual(['superseded_by: the artifact names itself']);
    edit(prd, /superseded_by:.*/, 'superseded_by:');
    const next = p.sibling(prd, 'Opt-in v2');
    edit(next, /superseded_by:.*/, `superseded_by: ${prd}`);
    expect(lint(next).map((f) => `${f.rule} ${f.message}`)).toContain(
      'PRD-08 superseded_by: only a PRD in force or superseded names a replacement',
    );
  });

  it('FDD-08: the same for an FDD', () => {
    p.approve(prd);
    const fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
    p.approve(fdd);
    p.replace(fdd);
    edit(fdd, /superseded_by: .*/, 'superseded_by: FDD-0099');
    expect(rules(fdd)).toEqual(['FDD-08:error']);
  });

  it('a PRD or an FDD carries superseded_by, empty, from its creation', () => {
    expect(Object.keys(p.get(prd).frontMatter).at(-1)).toBe('superseded_by');
    expect(p.get(prd).frontMatter.superseded_by).toBeNull();
    expect(p.read(prd)).toMatch(/related_adrs: \[\]\nsuperseded_by:\n---/);
    expect(lint(prd)).toEqual([]);
  });

  it('FM-02: a PRD written before the field existed is missing it', () => {
    edit(prd, 'superseded_by:\n', '');
    expect(rules(prd)).toEqual(['FM-02:error', 'PRD-08:error']);
  });
});

describe('the links between documents', () => {
  const messages = (id: string, as?: string) => lint(id, as).map((f) => `${f.rule} ${f.message}`);
  beforeEach(() => p.approve(prd));

  it('are clean after every command that writes them', () => {
    const c1 = p.correct(prd);
    p.correct(c1);
    const c3 = p.correct(prd);
    p.replace(c3);
    p.replace(prd);
    for (const a of p.index().all.filter((x) => x.kind === 'prd'))
      expect(messages(a.id), a.id).toEqual([]);
  });

  it('LNK-01: each side names the other', () => {
    const correction = p.correct(prd);
    edit(correction, /amends: .*\n/, '');
    expect(messages(prd)).toEqual([
      `LNK-01 amended_by: ${correction} does not name this document in amends`,
    ]);
    edit(correction, /(superseded_by:.*\n)/, `$1amends: ${prd}\n`);
    edit(prd, /amended_by:\n.*\n/, '');
    expect(messages(correction)).toEqual([
      `LNK-01 amends: ${prd} does not name this document in amended_by`,
    ]);

    const other = p.sibling(prd, 'Other');
    p.approve(other);
    const by = p.replace(other);
    edit(by, /supersedes:\n.*\n/, `supersedes:\n  - ${prd}\n`);
    expect(messages(by)).toEqual([
      `LNK-01 supersedes: ${prd} does not name this document in superseded_by`,
    ]);
    expect(messages(other)).toEqual([
      `LNK-01 superseded_by: ${by} does not name this document in supersedes`,
    ]);
  });

  it('LNK-02: a link names an existing document of the kind, another one, once', () => {
    edit(
      prd,
      /(superseded_by:.*\n)/,
      `$1supersedes:\n  - HLD-0001\n  - nothing\n  - ${prd}\namends: PRD-0099\n`,
    );
    expect(messages(prd)).toEqual([
      'LNK-02 supersedes: HLD-0001 is not an existing PRD',
      'LNK-02 supersedes: nothing is not an existing PRD',
      'LNK-02 supersedes: the artifact names itself',
      'LNK-02 amends: PRD-0099 is not an existing PRD',
    ]);
    edit(prd, /supersedes:[\s\S]*?amends: .*\n/, '');
    const correction = p.correct(prd);
    edit(prd, `  - ${correction}\n`, `  - ${correction}\n  - ${correction}\n`);
    expect(messages(prd)).toEqual(['LNK-02 amended_by: an ID is listed twice']);
  });

  it('LNK-03: the status is the one the links give', () => {
    const say = (status: string) => {
      edit(prd, /^status: .*$/m, `status: ${status}`);
      return messages(prd);
    };
    expect(say('superseded')).toEqual(['LNK-03 superseded needs superseded_by']);
    expect(say('amended')).toEqual(['LNK-03 amended needs a correction in force in amended_by']);
    say('approved');
    const correction = p.correct(prd);
    expect(say('approved')).toEqual([
      `LNK-03 approved, but ${correction} in amended_by is in force: it is amended`,
    ]);
    edit(prd, /(amended_by:\n.*\n)/, '$1deprecated_reason: Gone\n');
    expect(say('deprecated')).toEqual([
      `LNK-03 deprecated, but its correction ${correction} is still in force`,
    ]);
    expect(say('amended')).toEqual([
      'LNK-03 deprecated_reason belongs to a deprecated document only',
    ]);
  });

  it('LNK-03: a replacement that waits replaced nothing, and a draft has no correction', () => {
    const by = p.replace(prd);
    edit(by, /^status: .*$/m, 'status: review');
    edit(by, /approved_by: .*\napproved_at: .*\n/, '');
    expect(messages(prd)).toEqual([
      `LNK-03 superseded_by: ${by} is review, so it replaced nothing`,
    ]);
    const next = p.sibling(prd, 'Later');
    edit(next, /(superseded_by:.*\n)/, `$1amended_by:\n  - ${by}\n`);
    expect(messages(next)).toContain('LNK-03 a draft document has no amended_by');
  });

  it('FM-02: the optional fields keep their place', () => {
    edit(prd, /(superseded_by:.*\n)/, `deprecated_reason: Gone\n$1`);
    expect(rules(prd)).toContain('FM-02:error');
  });

  it('FM-06: the reason is one line of at most 300 characters', () => {
    p.deprecate(prd);
    edit(prd, /deprecated_reason: .*/, `deprecated_reason: ${'x'.repeat(301)}`);
    expect(rules(prd)).toEqual(['FM-06:error']);
  });
});

describe('a document an earlier kodi wrote', () => {
  const messages = (id: string) => lint(id).map((f) => `${f.rule}:${f.severity} ${f.message}`);

  it('LNK-04: a replaced one and its replacement are warnings, not errors', () => {
    p.approve(prd);
    const by = p.replace(prd);
    edit(prd, 'status: superseded', 'status: deprecated');
    edit(by, /supersedes:\n.*\n/, '');
    expect(messages(prd)).toEqual([
      `LNK-04:warning not migrated: it was replaced by ${by}, so it is superseded; run kodi upgrade`,
    ]);
    expect(messages(by)).toEqual([
      `LNK-04:warning not migrated: supersedes is missing ${prd}; run kodi upgrade`,
    ]);
    expect(p.get(prd).frontMatter.status).toBe('superseded');
    expect(p.get(prd).stored.status).toBe('deprecated');
    expect(listOf(p.get(by), 'supersedes')).toEqual([prd]);
    expect(Object.keys(p.get(by).frontMatter).slice(-2)).toEqual(['superseded_by', 'supersedes']);
  });

  it('LNK-04: a deprecated one with no reason', () => {
    p.approve(prd);
    edit(prd, 'status: approved', 'status: deprecated');
    expect(messages(prd)).toEqual([
      `LNK-04:warning deprecated with no reason; record it with kodi spec deprecate ${prd} ` +
        '--reason "<why>"',
    ]);
  });

  it('reads as it is when what it names cannot have replaced it', () => {
    p.approve(prd);
    const other = p.sibling(prd, 'Other');
    p.approve(other);
    for (const [id, by] of [
      [prd, other],
      [other, prd],
    ]) {
      edit(id, 'status: approved', 'status: deprecated');
      edit(id, /superseded_by:.*/, `superseded_by: ${by}`);
    }
    expect(p.get(prd).frontMatter.status).toBe('deprecated');
    expect(p.get(prd).frontMatter).not.toHaveProperty('supersedes');
  });
});

describe('an HLD', () => {
  it('HLD-02: the Derived Artifacts table follows the links, and --fix rewrites it', () => {
    const table =
      /\| Artifact \(prd \/ adr \/ fdd\) \| Type \| Name \| ID \|\n\|---\|---\|---\|---\|\n(?:\|.*\n)+/;
    p.write(
      hld,
      p
        .read(hld)
        .replace(
          table,
          '| Artifact (prd / adr / fdd) | Type | Name | ID |\n|---|---|---|---|\n| adr | full | Planned decision |  |\n| prd | feature | Gone | PRD-0042 |\n',
        ),
    );
    const found = lint(hld);
    expect(found.map((f) => f.rule)).toEqual(['HLD-01', 'HLD-02']);
    expect(found[1].message).toContain('PRD-0001');

    const before = p.read(hld);
    expect(fixArtifact(p.index(), p.get(hld))).toEqual(['Derived Artifacts']);
    const after = p.read(hld);
    expect(after).toContain(
      '| adr | full | Planned decision |  |\n| prd | feature | Opt-in | PRD-0001 |\n',
    );
    expect(after).not.toContain('PRD-0042');
    expect(after.split('## 11. Derived Artifacts')[0]).toBe(
      before.split('## 11. Derived Artifacts')[0],
    );
    expect(after.split('## 12. Diagrams')[1]).toBe(before.split('## 12. Diagrams')[1]);
    expect(lint(hld)).toEqual([]);
  });

  it('HLD-03: a decision that needs an ADR wants one listed, as a warning', () => {
    const other = p.create({ kind: 'hld', type: 'feature', name: 'Billing' });
    p.fill(other, { keyDecisions: [{ decision: 'Broker', options: 'A, B', needsAdr: true }] });
    expect(rules(other, 'approved')).toEqual(['HLD-03:warning']);
  });

  it('HLD-04: only C4 context and container diagrams', () => {
    const other = p.create({ kind: 'hld', type: 'feature', name: 'Billing' });
    p.write(other, p.read(other).replace('C4Container', 'C4Component'));
    expect(lint(other).map((f) => f.rule)).toEqual(['HLD-04']);
    p.write(other, p.read(other).replace('flowchart LR', 'gantt'));
    expect(lint(other).map((f) => f.rule)).toEqual(['HLD-04', 'DIA-01']);
  });
});

describe('an FDD', () => {
  let fdd: string;
  beforeEach(() => {
    p.approve(prd);
    fdd = p.create({ kind: 'fdd', type: 'feature', name: 'Flow', from: [prd] });
  });

  it('FDD-03: a requirement source names an artifact the FDD derives from', () => {
    p.fill(fdd, {
      functionalRequirements: [
        { id: 'FR-01', requirement: 'One', source: 'PRD-0001#FR-01' },
        { id: 'FR-02', requirement: 'Two', source: 'HLD-0001' },
        { id: 'FR-03', requirement: 'Three', source: 'PRD-0077#FR-01' },
      ],
    });
    expect(lint(fdd, 'review').map((f) => `${f.rule}:${f.severity} ${f.message}`)).toEqual([
      'FDD-03:warning Functional Requirements › FR-02: source HLD-0001 is not in derived_from',
      'FDD-03:warning Functional Requirements › FR-03: source PRD-0077 does not exist',
    ]);
  });

  it('FDD-04 and FDD-05: a use case has a main flow, and its other flows leave from a real step', () => {
    const useCase = {
      id: 'UC-01',
      name: 'Opt in',
      actor: 'User',
      preconditions: 'Signed in',
      postconditions: 'Saved',
      mainFlow: [{ actorAction: 'Clicks', systemResponse: 'Saves' }],
      otherFlows: [
        { id: 'AF-01', type: 'exception', atStep: 3, condition: 'Offline', whatHappens: 'Error' },
      ],
    };
    p.fill(fdd, { useCases: [useCase] });
    expect(rules(fdd, 'review')).toEqual(['FDD-05:warning']);
    p.fill(fdd, { useCases: [{ ...useCase, mainFlow: [], otherFlows: [] }] });
    expect(rules(fdd, 'review')).toContain('FDD-04:error');
  });

  it('FDD-06: a PRD above it that left force is a warning, an amended one is not', () => {
    p.fill(fdd, { functionalRequirements: [{ id: 'FR-01', requirement: 'One' }] });
    p.correct(prd);
    expect(lint(fdd)).toEqual([]);
    const by = p.replace(prd);
    expect(lint(fdd).map((f) => `${f.rule}:${f.severity} ${f.message}`)).toEqual([
      'FDD-06:warning derived_from: PRD-0001 is superseded',
    ]);
    edit(fdd, `derived_from:\n  - ${prd}`, `derived_from:\n  - ${by}`);
    p.deprecate(by);
    expect(lint(fdd).map((f) => f.message)).toEqual([`derived_from: ${by} is deprecated`]);
  });
});

describe('an ADR', () => {
  it('ADR-02: every decision starts with "We will"', () => {
    const adr = p.create({ kind: 'adr', type: 'lightweight', name: 'Queue', from: [hld] });
    p.fill(adr, { decision: ['Use the queue'] });
    expect(rules(adr, 'review')).toEqual(['ADR-02:error']);
  });

  it('ADR-03, ADR-04 and ADR-05: options, their pros and cons, and the chosen one agree', () => {
    const adr = p.create({ kind: 'adr', type: 'full', name: 'Broker', from: [hld] });
    p.fill(adr);
    expect(rules(adr, 'review')).toEqual(['ADR-03:warning']);
    p.fill(adr, {
      consideredOptions: [
        { option: 'Queue', summary: 'Existing' },
        { option: 'Broker', summary: 'New' },
      ],
      prosAndConsOfTheOptions: [
        { option: 'Broker', arguments: [{ argument: 'Scales', type: 'good' }] },
        { option: 'Queue', arguments: [{ argument: 'Simple', type: 'good' }] },
      ],
      decisionOutcome: {
        chosenOption: 'Cron',
        justification: 'Why not',
        consequences: [{ consequence: 'More ops', type: 'negative' }],
        confirmation: [],
      },
    });
    expect(rules(adr, 'review').sort()).toEqual(['ADR-04:error', 'ADR-05:error']);
  });

  it('ADR-07 and ADR-09: a superseded ADR still listed, and what superseded_by names', () => {
    const adr = p.create({
      kind: 'adr',
      type: 'lightweight',
      name: 'Queue',
      from: [prd],
      linkBack: true,
    });
    p.approve(adr);
    p.replace(adr);
    expect(lint(adr).map((f) => `${f.rule} ${f.message}`)).toEqual([
      'ADR-07 PRD-0001 (draft) still lists this superseded ADR',
    ]);
    expect(rules(prd)).toEqual(['PRD-06:warning']);
    edit(adr, /superseded_by: .*/, 'superseded_by: ADR-0099');
    expect(rules(adr)).toContain('ADR-09:error');
  });
});
