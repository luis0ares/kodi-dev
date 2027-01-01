import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ORCHESTRATOR_BOOTSTRAP } from '../src/bootstrap.js';
import { LocalTicketProvider } from '../src/providers/local.js';
import { subTaskReadiness } from '../src/providers/sub-tasks.js';
import { AUTHOR, specProject } from './helpers/spec-project.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const raw = (path: string) => readFileSync(join(ROOT, path), 'utf-8');
const flat = (path: string) => raw(path).replace(/\s+/g, ' ');

const WRITER = 'assets/agents/planning/tasks-writer.md';
const TASKS = 'assets/skills/kodi-tasks/SKILL.md';
const BUILD = 'assets/skills/kodi-build/SKILL.md';
const TICKETS = 'assets/skills/kodi-cli/references/tickets.md';

describe('the draft tasks-writer shows', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  it('is one the CLI creates a ticket from, with its foundation and what can start together', async () => {
    const draft = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(raw(WRITER))![1]);
    const p = specProject();
    dir = p.dir;
    const hld = p.approvedHld();
    const prd = p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] });
    p.approve(prd);
    const provider = new LocalTicketProvider(p.dir);
    // The documents and the ticket it cites belong to another project.
    const cites = { derived_from: [prd], related_adrs: [], depends_on: [] };
    const t = await provider.create({ ...draft, ...cites }, { hld, author: AUTHOR });
    expect(t.subTasks.map((s) => s.dependsOn)).toEqual([
      [],
      ['ST-01'],
      ['ST-01'],
      ['ST-02', 'ST-03'],
    ]);
    expect(t.subTasks[0].notes).toMatch(/^Foundation\. .*ST-02 fills it$/);
    expect(t.subTasks[1].notes).toContain('Fills the route stub of ST-01');
    const { subTasks } = await provider.setSubTask(t.key, 'ST-01', 'done');
    expect(subTaskReadiness(subTasks).ready.map((s) => s.id)).toEqual(['ST-02', 'ST-03']);
  });
});

describe('what the texts say about sub tasks', () => {
  const rules: Array<[string, string, string[]]> = [
    [
      'tasks-writer splits into sub tasks first, and into tickets only in the plan',
      WRITER,
      [
        '**Every ticket has at least one sub task**',
        'A step of the work is a sub task, not a ticket',
        'Nothing is split or turned into a ticket during the build',
        'You never run `kodi`',
        '**no ticket asks for the full gate.**',
      ],
    ],
    [
      'tasks-writer gives each sub task what it depends on, and only when needed',
      WRITER,
      [
        '**Every sub task has `dependsOn`:**',
        '**Write a dependency for two reasons only:**',
        'both touch the same region of the code and the foundation does not hold what they share',
        'so the build can run the two at the same time',
        '**Never write `parallel:` in the notes.**',
      ],
    ],
    [
      'tasks-writer plans one foundation, with every stub filled',
      WRITER,
      [
        '`ST-01` is the foundation: stubs, contracts and common files such as indexes and routes',
        'none when it has a single sub task',
        '**Stubs live in the foundation only.**',
        'A stub nobody fills is not planned',
      ],
    ],
    [
      'tasks-writer covers every requirement, from the correction when there is one',
      WRITER,
      [
        'you take the requirement from it and cite it',
        'Never cite a `superseded` or `deprecated` artifact',
        '**Every requirement lands in at least one ticket:**',
        'verbatim. Never reworded, never merged',
      ],
    ],
    [
      'kodi-tasks sends each defect of a draft back once',
      TASKS,
      [
        'Send it back once by `SendMessage` with the exact gap',
        'A defect that is still there is shown to the human with the table',
        "an **Uncovered** requirement, an **Orphan** ticket, a non-empty **Owner's words not served**",
        'a ticket with no sub task;',
        'a sub task without its `dependsOn` list',
        'or a cycle;',
        'and no foundation as `ST-01`',
        'a stub outside the foundation, or one with no sub task that fills it',
        'two sub tasks that touch the same region of the code with no dependency between them',
        'one that cites a `superseded` or `deprecated` artifact',
        'anything about a full gate',
        'a chain of small tickets',
      ],
    ],
    [
      'kodi-tasks shows the dependencies before the human approves, and creates after',
      TASKS,
      [
        'Can start together:',
        'change a dependency',
        'Here is where the split is decided',
        'For each draft, in the order the writer gave',
        'each dependency between two of them a Predecessor link',
        'Send the refusal to the writer',
      ],
    ],
    [
      'kodi-build takes parallel work from the dependencies',
      BUILD,
      [
        'kodi tickets subtask list-ready <key>',
        'Nothing is split or turned into a ticket during the build',
        '**every sub task is `done` and every acceptance criterion is MET**',
      ],
    ],
    [
      'the tickets reference explains the table, the old tickets and what is gone',
      TICKETS,
      [
        'kodi tickets subtask list-ready TASK-0012',
        '--depends-on ST-02',
        'A `parallel:` prefix in the notes is plain text and has no effect',
        'A table with no Depends on column is read as a sequence',
        'A ticket with no sub task can still be started, handed off and closed',
        'A sub task `promoted to TASK-NNNN` counts as done',
        '`kodi tickets subtask promote` no longer exists',
      ],
    ],
  ];

  it.each(rules)('%s', (_name, path, texts) => {
    for (const text of texts) expect(flat(path)).toContain(text);
  });

  it('no skill, agent, template or law teaches promotion or the parallel prefix', () => {
    const files = readdirSync(join(ROOT, 'assets'), { recursive: true, encoding: 'utf-8' })
      .filter((f) => f.endsWith('.md') && statSync(join(ROOT, 'assets', f)).isFile())
      .map((f) => join('assets', f));
    const lines = [
      ...files.flatMap((f) =>
        raw(f)
          .split('\n')
          .map((line) => `${f}: ${line}`),
      ),
      ...ORCHESTRATOR_BOOTSTRAP.split('\n'),
    ];
    const allowed =
      /no longer exists|has no effect|\*\*Never write `parallel:`|`promoted to TASK-NNNN` counts as done/;
    expect(lines.filter((l) => /promot|parallel:/i.test(l) && !allowed.test(l))).toEqual([]);
  });
});

describe('the changelog', () => {
  it('announces what breaks about sub tasks, with what to do instead', () => {
    const top = raw('CHANGELOG.md').split(/\n## /)[1].replace(/\s+/g, ' ');
    expect(top).toMatch(/^Unreleased/);
    const breaks = top.slice(top.indexOf('**Breaking'), top.indexOf('### What changed'));
    expect(breaks).toContain('What to do instead');
    expect(breaks).toContain('`kodi tickets subtask promote` is removed');
    expect(breaks).toContain(
      'with no sub task is refused, and so is a sub task with no `dependsOn`',
    );
    expect(breaks).toContain('`parallel:` in the notes of a sub task has no effect');
    expect(breaks).toContain('Existing tickets keep working as they are');
    expect(top).toContain('`kodi tickets subtask list-ready <key>`');
    expect(top).toContain('`--depends-on <ST-NN>`');
  });
});
