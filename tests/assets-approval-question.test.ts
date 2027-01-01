import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isApprovalQuestion, readApprovalQuestion } from '../src/approval.js';
import { ORCHESTRATOR_BOOTSTRAP } from '../src/bootstrap.js';

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));
const README = fileURLToPath(new URL('../README.md', import.meta.url));
const CHANGELOG = fileURLToPath(new URL('../CHANGELOG.md', import.meta.url));

function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return markdownFiles(path);
    return name.endsWith('.md') ? [path] : [];
  });
}

const shipped = markdownFiles(join(ASSETS, 'skills'))
  .concat(markdownFiles(join(ASSETS, 'agents')))
  .map((f) => ({ where: relative(ASSETS, f), text: readFileSync(f, 'utf-8') }));

const skill = (name: string) =>
  readFileSync(join(ASSETS, 'skills', name, 'SKILL.md'), 'utf-8').replace(/\s+/g, ' ');

const asset = (path: string) => readFileSync(join(ASSETS, path), 'utf-8').replace(/\s+/g, ' ');

const OPTIONS: Record<string, string> = {
  approve: 'Approve | Change it | Not now (Recommended)',
  deprecate: 'Approve | Change it | Not now (Recommended)',
  done: 'Approve | Change it | Not now (Recommended)',
  reopen: 'Reopen | Not now',
};

const SUMMARY = ['Title', 'Status', 'Open questions', 'Path'];

/** The lines that may follow the path, in their order, by action. */
const REACH: Record<string, string[]> = {
  approve: ['Replaces', 'Corrects', 'Corrections taken along'],
  deprecate: ['Reason', 'Corrections taken along'],
  done: [],
  reopen: [],
};

interface Question {
  where: string;
  action: string;
  id: string;
  header: string | undefined;
  lines: string[];
  options: string | undefined;
}

/** Every approval question a skill shows, read from its header-question-options block. */
function questions(): Question[] {
  return shipped.flatMap(({ where, text }) => {
    const lines = text.split('\n').map((l) => l.trim());
    return lines.flatMap((line, i) => {
      const m = /^question:\s+\[kodi-approval\] (\S+) (\S+)$/.exec(line);
      if (!m) return [];
      const header = /^header:\s+(\S+)$/.exec(lines[i - 1] ?? '')?.[1];
      const end = lines.findIndex((l, at) => at > i && /^(options:|```)/.test(l));
      const options = /^options:\s+(.+)$/.exec(lines[end] ?? '')?.[1];
      return [{ where, action: m[1], id: m[2], header, lines: lines.slice(i + 1, end), options }];
    });
  });
}

const labelOf = (line: string) => line.split(':')[0];

/** The example as a session would ask it, with sample values where the skill has placeholders. */
function asked(q: Question, lines: string[]) {
  const sampleId: Record<string, string> = {
    '<HLD-ID>': 'HLD-0001',
    '<ID>': 'PRD-0009',
    '<key>': 'TASK-0012',
  };
  const id = sampleId[q.id] ?? q.id;
  const value: Record<string, string> = {
    Replaces: 'PRD-0003, PRD-0004',
    Corrects: 'PRD-0005',
    Reason: 'The project no longer sends text messages',
    'Corrections taken along': 'PRD-0006',
  };
  const filled = lines.map((l) =>
    l.includes('<') ? `${labelOf(l)}: ${value[labelOf(l)] ?? 'sample'}` : l,
  );
  return {
    id,
    question: {
      question: [`[kodi-approval] ${q.action} ${id}`, ...filled].join('\n'),
      header: id,
      options: (q.options ?? '').split(' | ').map((label) => ({ label })),
      multiSelect: false,
    },
  };
}

describe('the approval question the skills ask', () => {
  // The generic template in the kodi-cli skill holds placeholders, not an action.
  const all = questions().filter((q) => !q.action.startsWith('<'));

  it('is shown for approve, reopen, deprecate and done', () => {
    expect(new Set(all.map((q) => q.action))).toEqual(new Set(Object.keys(OPTIONS)));
  });

  it('puts the ID in the header and the marker, action and ID on the first line', () => {
    for (const q of all) {
      expect(q.header, q.where).toBe(q.id);
      expect(Object.keys(OPTIONS), q.where).toContain(q.action);
    }
  });

  it('follows the first line with the title, status, open questions and path', () => {
    for (const q of all) {
      expect(q.lines.slice(0, 4).map(labelOf), q.where).toEqual(SUMMARY);
    }
  });

  it('shows below the path only the lines of its action, in order', () => {
    for (const q of all) {
      const more = q.lines.slice(4).map(labelOf);
      expect(more, `${q.where} ${q.action}`).toEqual(
        REACH[q.action].filter((l) => more.includes(l)),
      );
      expect(more.includes('Reason'), q.where).toBe(q.action === 'deprecate');
    }
  });

  it('is accepted by the reader the guard uses, with and without the lines that may not apply', () => {
    for (const q of all) {
      const always = q.lines.filter((l, i) => i < 4 || labelOf(l) === 'Reason');
      for (const lines of [q.lines, always]) {
        const { id, question } = asked(q, lines);
        expect(isApprovalQuestion(question), q.where).toBe(true);
        expect(readApprovalQuestion(question), `${q.where} ${q.action}`).toMatchObject({
          ok: true,
          id,
          action: q.action,
        });
      }
    }
  });

  it('is read with what each worked example shows', () => {
    const shown = all
      .filter((q) => q.where === 'skills/kodi-cli/SKILL.md')
      .map((q) => readApprovalQuestion(asked(q, q.lines).question));
    expect(shown).toMatchObject([
      { shown: { replaces: ['ADR-0007'], corrects: [], corrections: ['ADR-0008', 'ADR-0009'] } },
      { shown: { replaces: [], corrects: ['PRD-0003'], corrections: [] } },
      {
        shown: {
          reason: 'The project no longer runs background jobs',
          corrections: ['ADR-0008'],
        },
      },
    ]);
  });

  it('offers exactly the options of its action', () => {
    for (const q of all) expect(q.options, `${q.where} ${q.action}`).toBe(OPTIONS[q.action]);
  });

  it('is shown by every skill that leads to a human-only step', () => {
    const asking = new Set(all.map((q) => q.where.split('/').slice(0, 2).join('/')));
    for (const s of ['kodi-plan', 'kodi-clarify', 'kodi-discover', 'kodi-reconciliate']) {
      expect(asking).toContain(`skills/${s}`);
    }
    expect(all.some((q) => q.where === 'skills/kodi-build/SKILL.md' && q.action === 'done')).toBe(
      true,
    );
    expect(all.some((q) => q.action === 'reopen')).toBe(true);
  });

  it('is described once, with the command each approving answer runs', () => {
    const cli = skill('kodi-cli');
    expect(cli).toContain('## The approval question');
    expect(cli).toContain('`kodi spec set-status <ID> approved`');
    expect(cli).toContain('`kodi spec set-status <HLD-ID> draft`');
    expect(cli).toContain('`kodi spec deprecate <ID> --reason "<text>"`');
    expect(cli).toContain('`kodi tickets set-status <key> Done --yes`');
    expect(cli).toContain('One call holds up to 4');
    expect(cli).toContain('ADRs, then PRDs, then FDDs');
  });

  it('explains each line that shows what the answer does, in the order the reader wants', () => {
    const cli = skill('kodi-cli');
    const at = ['Replaces', 'Corrects', 'Reason', 'Corrections taken along'].map((l) =>
      cli.indexOf(`| \`${l}: `),
    );
    expect(at.every((n) => n > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(cli).toContain('Run `kodi spec get <ID>` right before asking');
  });
});

describe('what the skills do with the answer', () => {
  it('kodi-plan checks the git identity before the investigator runs', () => {
    const plan = skill('kodi-plan');
    const check = plan.indexOf('git config user.email');
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(plan.indexOf('spawn `plan-investigator`'));
  });

  it('kodi-plan applies approvals in dependency order and loops on Change it', () => {
    const plan = skill('kodi-plan');
    expect(plan).toContain('the ADRs first, then the PRDs, then the FDDs');
    expect(plan).toContain('up to four per `AskUserQuestion` call');
    expect(plan).toMatch(
      /`Change it`\*\* → ask what to change, move it back \(`kodi spec set-status <ID> draft`\)/,
    );
    expect(plan).toContain('The HLD stays `draft` throughout');
    expect(plan).toContain('**`Not now`** → stop. The HLD stays `draft`.');
  });

  it('kodi-build turns Change it on Done into a sub task and keeps the ticket in To review', () => {
    const build = skill('kodi-build');
    expect(build).toContain('`kodi tickets subtask add <key> "<note>" --yes`');
    expect(build).toContain('The ticket stays in `To review`');
    expect(build).toContain('run `kodi tickets set-status <key> Done --yes` yourself');
  });

  it('runs the command on the approving answer instead of handing it to the human', () => {
    for (const s of ['kodi-plan', 'kodi-clarify', 'kodi-discover', 'kodi-reconciliate']) {
      const text = skill(s);
      expect(text, s).toMatch(/run `kodi spec set-status <(?:HLD-)?ID> approved` yourself/);
      expect(text, s).not.toMatch(/give (?:them|the human) the (?:approval )?commands?/i);
    }
  });
});

describe('a document in force that has to change', () => {
  it('kodi-plan offers to correct, replace, deprecate or keep it, and recommends one', () => {
    const plan = skill('kodi-plan');
    for (const option of ['Correct', 'Replace', 'Deprecate', 'Keep']) {
      expect(plan).toContain(`| **${option}** it |`);
    }
    expect(plan).toContain('what stays in force and which corrections leave with the document');
    expect(plan).toContain('You recommend; the human chooses');
    expect(plan).toContain("into the HLD's Key Decisions");
  });

  it('kodi-plan names what a new document changes before its approval question', () => {
    const plan = skill('kodi-plan');
    const question = plan.indexOf('## 9. Sign-off');
    for (const name of [
      'kodi spec supersede <old ID> --by <new ID>',
      'kodi spec amend <corrected ID> --by <new ID>',
    ]) {
      expect(plan.indexOf(name)).toBeGreaterThan(plan.indexOf('## 8. Create and fill'));
      expect(plan.indexOf(name)).toBeLessThan(question);
    }
    expect(plan.indexOf('Show what the approval does to other documents')).toBeGreaterThan(
      question,
    );
  });

  it('kodi-plan deprecates only after the HLD is approved, and asks about what derives from it', () => {
    const plan = skill('kodi-plan');
    const ask = plan.indexOf('[kodi-approval] deprecate <ID>');
    expect(ask).toBeGreaterThan(plan.indexOf('Stop here until the HLD is `approved`'));
    expect(
      plan.indexOf('run `kodi spec deprecate <ID> --reason "<text>"` yourself'),
    ).toBeGreaterThan(ask);
    expect(plan).toContain('It lists the documents still in force that derive from it');
    expect(plan).toContain('one by one: keep it, or correct, replace or deprecate it too');
  });

  it('kodi-plan brings what still holds into the replacement and keeps the old one on Not now', () => {
    const plan = skill('kodi-plan');
    expect(plan).toContain('A correction taken along that still holds is a change like this');
    expect(plan).toContain('What it replaces or corrects stays as it was');
    expect(plan).toContain("ask that artifact's question again, with what is true now");
  });

  it('kodi-clarify edits none and skips what was left out', () => {
    const clarify = skill('kodi-clarify');
    expect(clarify).toContain(
      '**An artifact with `left_out`** was replaced or deprecated. Skip it',
    );
    expect(clarify).toContain('`/kodi-plan <story>` corrects it, replaces it or deprecates it');
  });

  it('kodi-tasks takes what is in force and leaves the rest out', () => {
    const tasks = skill('kodi-tasks');
    expect(tasks).toContain('is not in force (`approved` or `amended`)');
    expect(tasks).toContain('**What was replaced or deprecated does not fail the check.**');
    expect(tasks).toContain('A `superseded` artifact whose last replacement is not in force');
  });

  it('the planning agents read an amended document together with its corrections', () => {
    const investigator = asset('agents/planning/plan-investigator.md');
    expect(investigator).toContain('every `approved` or `amended` PRD, FDD or ADR');
    expect(investigator).toContain('**Report an `amended` one together with its corrections:**');
    const writer = asset('agents/planning/plan-writer.md');
    expect(writer).toContain(
      'Documents to change: - <ID> → correct | replace | deprecate: <reason>',
    );
    expect(writer).toContain('**A correction holds only what it corrects.**');
    expect(asset('agents/planning/tasks-writer.md')).toContain(
      'Never cite a `superseded` or `deprecated` artifact',
    );
  });

  it('the command that corrects a document is told apart from the one that edits a ticket', () => {
    for (const path of ['SKILL.md', 'references/lifecycle.md']) {
      expect(asset(`skills/kodi-cli/${path}`), path).toContain(
        '`kodi spec amend` is not `kodi tickets amend`',
      );
    }
  });

  it('no text says a replaced document becomes deprecated', () => {
    const texts = shipped.concat(
      markdownFiles(join(ASSETS, 'templates')).map((f) => ({
        where: relative(ASSETS, f),
        text: readFileSync(f, 'utf-8'),
      })),
      { where: 'README.md', text: readFileSync(README, 'utf-8') },
      { where: 'bootstrap', text: ORCHESTRATOR_BOOTSTRAP },
    );
    for (const { where, text } of texts) {
      const flat = text.replace(/\s+/g, ' ');
      expect(flat, where).not.toMatch(/deprecate[sd]? (?:this \w+ |it )?when (?:that|the)/i);
      expect(flat, where).not.toMatch(/becomes `?deprecated`? (?:only )?when/i);
      expect(flat, where).not.toMatch(/approved ADR is never edited/i);
    }
  });
});

describe('what the planning commands keep doing', () => {
  const rules: [string, string, string[]][] = [
    [
      'kodi-plan starts from the owner words, as one story',
      'skills/kodi-plan/SKILL.md',
      [
        'Copy it exactly, typos included',
        'A list of small changes or follow-ups is one story',
        'It returns what the project already has that the story touches',
        'Each conflict goes to the human before anything else',
        '**An ADR in force that forbids the story is a conflict of this kind.**',
      ],
    ],
    [
      'kodi-plan asks twenty questions at most, one at a time',
      'skills/kodi-plan/SKILL.md',
      [
        'Grill, twenty questions at most, one at a time',
        'the sentence of the story that admits two readings, quoted',
        'the recommended option first',
      ],
    ],
    [
      'kodi-plan creates with the CLI, one level at a time',
      'skills/kodi-plan/SKILL.md',
      [
        'kodi spec new hld --type',
        'kodi spec lint <HLD-ID> --fix',
        "The HLD's Derived Artifacts table is the list",
        'an FDD needs its PRD in force',
        'move it to `review`',
        'Recommend `/kodi-design`',
      ],
    ],
    [
      'kodi-clarify works on the chain it reads from disk',
      'skills/kodi-clarify/SKILL.md',
      [
        'as many times as needed',
        'Run without an HLD ID',
        'kodi spec ready <HLD-ID> --json',
        'Only `draft` and `review` artifacts are clarified',
        'at most twenty questions, most blocking first, open questions before anything else',
        'one question per call',
        'deletes the row from Open Questions',
      ],
    ],
    ['kodi-tasks waits for the check', 'skills/kodi-tasks/SKILL.md', ['**It must pass.**']],
    [
      'kodi-discover writes the HLDs before what derives from them',
      'skills/kodi-discover/SKILL.md',
      ['`discover-investigator`', '`discover-writer`', 'foundation HLD', 'docs/kodi-v1/'],
    ],
    [
      'kodi-reconciliate changes documents only, in approved waves',
      'skills/kodi-reconciliate/SKILL.md',
      [
        '`discover-investigator`',
        '`discover-writer`',
        'never creates, migrates or touches tickets',
        'It writes no `CLAUDE.md` and no rule',
      ],
    ],
    [
      'kodi-design is optional and stays in the session',
      'skills/kodi-design/SKILL.md',
      [
        'It is never required and no other command asks for it',
        'You do this in the session',
        'Grill, twenty questions at most, one at a time',
        'An entry in `<design>/README.md`',
      ],
    ],
    [
      'plan-writer follows the design artifact and rewrites what is obsolete',
      'agents/planning/plan-writer.md',
      [
        'A design artifact is the source of truth for everything visible',
        'Never leave the old text beside the new',
        'quoted verbatim',
      ],
    ],
  ];

  it.each(rules)('%s', (_name, path, texts) => {
    for (const text of texts) expect(asset(path)).toContain(text);
  });

  it('the session laws keep the anchor, the single HLD and the human pace', () => {
    const laws = ORCHESTRATOR_BOOTSTRAP.replace(/\s+/g, ' ');
    expect(laws).toContain('copied verbatim into the HLD, never paraphrased');
    expect(laws).toContain('You do not auto-advance; the human runs each one');
    expect(laws).toContain('Small changes and follow-ups are planned like anything else');
  });
});

describe('the PRD, FDD and ADR templates', () => {
  const templates = ['prd', 'fdd', 'adr'].flatMap((kind) =>
    markdownFiles(join(ASSETS, 'templates', kind)).map((f) => [relative(ASSETS, f), f] as const),
  );

  it.each(templates)('%s names the six statuses and describes every link', (_name, file) => {
    const front = readFileSync(file, 'utf-8').split('\n---\n')[0];
    expect(front).toContain('# draft | review | approved | amended | superseded | deprecated\n');
    const fields = [...front.matchAll(/^(\w+):.*# \S/gm)].map((m) => m[1]);
    expect(fields.slice(-5)).toEqual([
      'superseded_by',
      'supersedes',
      'amended_by',
      'amends',
      'deprecated_reason',
    ]);
  });
});

describe('session laws, the README and the changelog', () => {
  const law = (n: number) =>
    ORCHESTRATOR_BOOTSTRAP.split(`\n${n}. `)[1]
      .split(`\n${n + 1}. `)[0]
      .replace(/\s+/g, ' ');

  it('law 2 keeps a deprecation for the human', () => {
    expect(law(2)).toContain('Only the human deprecates a document');
    expect(law(2)).toContain('Before approving or deprecating a document');
  });

  it('law 3 lets tickets start when the HLD is approved and everything derived is in force', () => {
    expect(law(3)).toContain(
      'no ticket before the HLD is approved and everything derived from it is in force, ' +
        '`approved` or `amended`, with no open question',
    );
  });

  it('law 4 follows the ADRs in force with their corrections', () => {
    expect(law(4)).toContain('Follow the ADRs in force, `approved` or `amended`, together with');
    expect(law(4)).toContain('An ADR in force is never edited');
    expect(law(4)).toContain("only the human's answer makes it happen");
  });

  it('the README explains the three choices and what the upgrade does to documents', () => {
    const readme = readFileSync(README, 'utf-8').replace(/\s+/g, ' ');
    for (const status of ['amended', 'superseded', 'deprecated']) {
      expect(readme).toContain(`| \`${status}\``);
    }
    expect(readme).toContain('Replaces: ADR-0007 Corrections taken along: ADR-0008');
    expect(readme).toContain('`kodi tickets amend` is something else');
    expect(readme).toContain('Review them with `git diff`');
  });

  it('the changelog opens with what changes, the refused questions and the upgrade', () => {
    const top = readFileSync(CHANGELOG, 'utf-8').split(/\n## /)[1].replace(/\s+/g, ' ');
    expect(top).toMatch(/^Unreleased/);
    for (const text of ['`amended`', '`superseded`', '`kodi spec amend', '`kodi spec deprecate']) {
      expect(top).toContain(text);
    }
    expect(top).toContain('is refused before you see it');
    expect(top).toContain(
      'It installs the skills that match this version and updates your documents',
    );
  });

  it('law 2 says the human approves by answering and the session runs the command', () => {
    const law2 = law(2);
    expect(law2).toContain('ask the approval question with AskUserQuestion');
    expect(law2).toContain('never skip it');
    expect(law2).toContain('The human approves by answering it');
    expect(law2).toContain('you run the command yourself');
    expect(law2).toContain('not an agent with a shell');
  });

  it('the everyday flow runs the approval and Done commands on the human answer', () => {
    const flow = ORCHESTRATOR_BOOTSTRAP.replace(/\s+/g, ' ');
    const steps = [
      '`kodi init`',
      '`/kodi-discover`',
      '`/kodi-plan <story>`',
      '`/kodi-clarify <HLD-ID>`',
      "answers Approve to the HLD's approval question and you run `kodi spec set-status <HLD-ID> approved`",
      '`/kodi-plan <HLD-ID>`',
      'approves each derived artifact the same way',
      '`/kodi-tasks <HLD-ID>`',
      '`/kodi-build <ticket>`',
      "answers Approve to the ticket's Done question and you run `kodi tickets set-status <key> Done`",
    ];
    const at = steps.map((s) => flow.indexOf(s, flow.indexOf('The everyday flow')));
    expect(at.every((n) => n > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('the README shows the question and states the threat model', () => {
    const readme = readFileSync(README, 'utf-8').replace(/\s+/g, ' ');
    expect(readme).toContain('[kodi-approval] approve HLD-0002');
    expect(readme).toContain("an agent's habit of approving its own work");
    expect(readme).toContain('It does not stop an agent with a shell');
  });
});
