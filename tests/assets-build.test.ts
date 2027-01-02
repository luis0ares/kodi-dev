import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ORCHESTRATOR_BOOTSTRAP } from '../src/bootstrap.js';
import { buildCli, type BuiltCli } from './helpers/built-cli.js';
import {
  ticketTemplate,
  worktreeProject,
  type WorktreeProject,
} from './helpers/worktree-project.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const raw = (path: string) => readFileSync(join(ROOT, path), 'utf-8');
const flatten = (text: string) => text.replace(/\s+/g, ' ');

const BUILD = 'assets/skills/kodi-build/SKILL.md';
const JUDGE = 'assets/agents/build/judge.md';
const ENGINEER = 'assets/agents/build/engineer.md';
const MEMORY = 'assets/skills/kodi-cli/references/task-memory.md';
const TICKETS = 'assets/skills/kodi-cli/references/tickets.md';
const GATE = 'assets/skills/kodi-cli/references/gate.md';

const shipped = [
  ...readdirSync(join(ROOT, 'assets'), { recursive: true, encoding: 'utf-8' })
    .map((f) => join('assets', f))
    .filter((f) => f.endsWith('.md') && statSync(join(ROOT, f)).isFile()),
  'README.md',
  'src/bootstrap.ts',
];

/** The text of one `## ` section of a file, on one line. */
function section(path: string, heading: string): string {
  const found = raw(path)
    .split(/\n(?=## )/)
    .find((s) => s.startsWith(`## ${heading}`));
  if (!found) throw new Error(`${path} has no section "${heading}"`);
  return flatten(found);
}

describe('the build team', () => {
  const frontMatter = (path: string) =>
    parse(raw(path).split(/^---$/m)[1]) as Record<string, string>;

  it('is an engineer and a judge', () => {
    expect(readdirSync(join(ROOT, 'assets/agents/build')).sort()).toEqual([
      'engineer.md',
      'judge.md',
    ]);
    expect(frontMatter(JUDGE).name).toBe('judge');
    expect(frontMatter(ENGINEER).name).toBe('engineer');
  });

  it.each([JUDGE, ENGINEER])('%s pins no model and cannot spawn or ask', (path) => {
    const fm = frontMatter(path);
    expect(fm).not.toHaveProperty('model');
    expect(fm.tools).not.toMatch(/\b(?:Agent|Task|AskUserQuestion|SendMessage)\b/);
    expect(flatten(raw(path))).toMatch(/[Yy]ou spawn nobody/);
    expect(flatten(raw(path))).toMatch(/never ask the human/);
  });

  it('lets the judge edit, and not create files', () => {
    expect(frontMatter(JUDGE).tools.split(', ').sort()).toEqual([
      'Bash',
      'Edit',
      'Glob',
      'Grep',
      'Read',
    ]);
  });

  it('leaves no trace of the reviewer or of two engineers in one checkout', () => {
    const left = shipped.flatMap((f) =>
      raw(f)
        .split('\n')
        .filter((l) => /\breviewer\b|second .?engineer|sub tasks in order/i.test(l))
        // The flag that names a person who reviews a pull request.
        .filter((l) => !/--reviewer\b/.test(l))
        .map((l) => `${f}: ${l}`),
    );
    expect(left).toEqual([]);
  });
});

describe('what the texts say', () => {
  const rules: Array<[string, string, string | undefined, string[]]> = [
    [
      'kodi-build asks everything first and moves nothing before Start',
      BUILD,
      '1. Ask, then start',
      [
        'Ask every question below, even when the invocation already answers it',
        '| Which ticket? |',
        '| Any complement? |',
        '| Branch or worktree? |',
        '**The go-ahead** is the last question, options `Start` and `Change it`',
        'In a worktree, a `?? <path>` that is a link named by `worktreeLinks` does not count',
        'how many engineers work at once',
        'Nothing on the board or in git changes before `Start`',
        'kodi spec context <key>',
        'kodi tickets start <key> --yes',
        '3 when it is absent. No command prints it',
        'must be committed',
        'needs 2.38 or later',
        'the ticket was not moved and the build does not start',
      ],
    ],
    [
      'kodi-build fills the slots with ready sub tasks',
      BUILD,
      '2. Build: the loop',
      [
        'kodi tickets subtask list-ready <key>',
        'At most `engineers` engineers work at the same time',
        'when it hands back, the slot is free',
        'takes the next free slot before any new sub task does',
        'With `engineers: 1`, sub tasks are built one at a time',
        'Worktree: <absolute path>',
        'the sub task is not started and stays `todo`',
        'The others go on',
        'It is checked and merged before any of them starts',
        'is one piece of work, `WHOLE`',
        'Never copy the text of a doubt, an answer or a return into it',
        'replaced by a new one of the same role',
        'Sub task status is yours alone',
        'Nothing is split or turned into a ticket during the build',
        'ask them only what is critical, rejected three times, blocked, or a deviation',
      ],
    ],
    [
      'kodi-build acts on each hand-back and merges only what was approved',
      BUILD,
      '3. What an agent hands back',
      [
        '`engineer`: `READY <commit>`',
        '`engineer`: `WAITING #<number>`',
        '`engineer`: `BLOCKED <reason>`',
        '`judge`: `APPROVED <commit>`',
        '`judge`: `RETURNED #<number>`',
        'recorded after the last `decision` of `session` about it. Two at most',
        'exactly the one the `judge` approved or the human accepted',
        'only after the merge succeeded',
        'Its new `READY` goes to the `judge` again before the merge',
        'kodi tickets worktree remove <key> ST-02 --yes',
      ],
    ],
    [
      'kodi-build takes only critical doubts and third rejections to the human',
      BUILD,
      '4. Doubts and third rejections',
      [
        'goes to the `judge`, never to the human',
        'contradict an ADR, change the scope or an acceptance criterion, bring a security or data-loss risk, or take an action that cannot be undone',
        'later escalated is listed again',
        "`Checked <commit>`, the tip after the `judge`'s own commit",
        '`Fix another way`',
        '`Accept as is`',
        '`Stop`',
        '**While a security finding is open, `Accept as is` is not offered**',
        'The count of returns starts again',
      ],
    ],
    [
      'kodi-build always ends on a new judge that sees no reasoning',
      BUILD,
      '5. The final review: always',
      [
        'for every ticket, whatever its size',
        'Spawn a **new** `judge`',
        'these three things and nothing else',
        'No ticket key, no summary, no reasons, no task memory, no earlier verdict',
        'one more than the last `FIX-NN`',
        '**Two rounds at most.** A round is one fix and the review after it',
        'entries of `session` about a `FIX-NN` that hold `VERDICT: blocking`',
        'What the human said on a `BLOCKED` fix is a `notice` about it too, and is no round',
        '**Not offered while a security finding is open.**',
        '**A security finding blocks** a sub task and the ticket like any unmet criterion',
        '`kodi gate --full` is not run here',
        'run through `kodi gate --scoped`, one at a time in the repository',
      ],
    ],
    [
      'kodi-build takes every deviation to the human and writes the ticket through kodi',
      BUILD,
      '6. Deviations',
      [
        "**Every `DEVIATION:` line**, an `engineer`'s or a `judge`'s, goes to the human before the close",
        'write it beside its criterion in the ticket',
        'kodi tickets amend <key>',
        'before the next worktree is cut',
        '**An old ticket with no sub task** cannot be edited without one',
      ],
    ],
    [
      'kodi-build hands off only a finished ticket, with what must stay in it',
      BUILD,
      '7. Close',
      [
        '**every sub task is `done` and every acceptance criterion is MET**',
        'or its deviation was accepted by the human',
        '**Write into the ticket what must stay.**',
        'kodi pr create --source slice/<key>',
        'kodi tickets hand-off <key> --yes',
        'Never push a `subtask/…` branch',
      ],
    ],
    [
      'kodi-build reports, asks the Done question and recommends no command',
      BUILD,
      '8. Report and the Done question',
      [
        '**what the `judge` decided without them:**',
        'question: [kodi-approval] done <key>',
        'options: Approve | Change it | Not now (Recommended)',
        'Recommend no other command',
        'gathering those follow-ups in one HLD in `draft`',
      ],
    ],
    [
      'kodi-build resumes from the ticket, the branches and task memory',
      BUILD,
      '9. Resume',
      [
        'Nothing finished is built again',
        'kodi tickets worktree list <key>',
        'kodi task-memory <key> list',
        '| not `done` | `merged` | Set it `done` |',
        'it reuses the work that is there',
        '| `in progress` | nothing |',
        'do not run `start`, the ticket is not moved',
        'pass it only when they say so',
        'the rounds already done still count, as step 5 counts them',
      ],
    ],
    [
      'the judge runs the checks first and never lets a security finding through',
      JUDGE,
      'How to check',
      [
        '1. **Regression tests** the criteria name. They come first',
        '2. **Linter**, through `kodi gate --scoped <changed paths>`',
        '3. **Leak checks** and any other gate',
        'never accepted as is',
        '### 4. Refactoring the code needs',
        'you add a `DEVIATION:` line',
      ],
    ],
    [
      'the build judge checks a sub task, returns it twice at most and answers doubts',
      JUDGE,
      'The build judge',
      [
        'git diff slice/<key>...HEAD',
        'the contracts in force',
        'Return a foundation with a stub no sub task fills',
        'This is the only thing you ever edit',
        'before your verdict',
        '`APPROVED <commit>`',
        '`RETURNED #<number>`',
        'A `?? <path>` that is a link named by `worktreeLinks` in `.claude/kodi-dev.yaml` does not count',
        '`Checked <commit>`, the full ID of the tip after your own commit',
        '**Two returns at most.**',
        '**Critical: never answer it.**',
        'Not sure counts as critical',
      ],
    ],
    [
      'the final judge reads the diff and the criteria only, and edits nothing',
      JUDGE,
      'The final judge',
      [
        'Nothing else, and you look for nothing else',
        'Never read task memory, the ticket, the plan documents, commit messages or an earlier review',
        '**Edit nothing.**',
        '**A stub left is a finding.**',
        'VERDICT: pass | blocking',
      ],
    ],
    [
      'the engineer builds one piece, in its own worktree, and commits it',
      ENGINEER,
      undefined,
      [
        'the absolute path of your worktree',
        '**Work only inside that path.**',
        '**Never** push',
        'Only the foundation',
        'without naming a sub task',
        'goes on as it is.** Nothing is split',
        '**Look first** in the ticket',
        'Always before you hand back',
        'git merge slice/<key>',
        '`READY <commit>`: everything is built, checked and **committed**',
        'prints nothing, apart from `?? <path>` for a link that `worktreeLinks` in `.claude/kodi-dev.yaml` names',
        'leave it out of what you stage',
        '`WAITING #<number>`',
        '`BLOCKED <reason>`',
        '**Never, under any circumstance, mention a kodi artifact in code.**',
        '**Never run `kodi gate --full`.**',
      ],
    ],
    [
      'the references explain the worktrees, the three keys, the memory and the gate base',
      TICKETS,
      undefined,
      [
        'kodi tickets worktree add TASK-0012 ST-02 --yes',
        '| `engineers` |',
        '| `worktreeLinks` |',
        '| `worktreeCommands` |',
        'every `kodi tickets` command that writes is refused',
      ],
    ],
    [
      'the memory reference says who is notified and when it goes',
      MEMORY,
      undefined,
      ['**nobody is notified of an entry**', 'Never record a secret', 'deletes its memory'],
    ],
    [
      'the gate reference gives the base of a sub task worktree',
      GATE,
      undefined,
      ['worktree of a sub task that is the ticket branch, `slice/<key>`'],
    ],
  ];

  it.each(rules)('%s', (_name, path, heading, texts) => {
    const text = heading ? section(path, heading) : flatten(raw(path));
    for (const t of texts) expect(text).toContain(t);
  });

  it('the laws give the judge its one exception and name what is critical', () => {
    const laws = flatten(ORCHESTRATOR_BOOTSTRAP);
    expect(laws).toContain('the `judge` decides a doubt that is not critical');
    expect(laws).toContain(
      'contradict an ADR, change scope or an acceptance criterion, bring a security or data-loss risk, or take an action that cannot be undone',
    );
    expect(laws).toContain('a new `judge` always reviews the whole ticket');
  });

  it('the changelog and the package name the same version', () => {
    const top = raw('CHANGELOG.md').split(/\n## /)[1];
    expect(top.split('\n')[0]).toBe(JSON.parse(raw('package.json')).version);
    for (const t of ['`judge`', '`engineers`', '`worktreeLinks`', '`worktreeCommands`']) {
      expect(top).toContain(t);
    }
    expect(top).toContain('The `reviewer` agent is removed');
  });

  it('every refusal of merge the skill names is one the CLI gives', () => {
    const source = raw('src/sub-task-worktrees.ts');
    const skill = section(BUILD, '3. What an agent hands back');
    for (const message of [
      'conflicts with ',
      'has nothing to merge',
      'has uncommitted changes in ',
      'changes the ticket file',
      'which is linked',
      'moved after it was approved',
      'has uncommitted changes: ',
      'was not merged:',
      'is here and not in git',
      'another merge runs in this checkout',
      'needs git 2.38 or later',
    ]) {
      expect(source).toContain(message);
      expect(skill).toContain(message);
    }
  });
});

describe('the commands the texts show', { timeout: 60_000 }, () => {
  let built: BuiltCli;
  let template: string;
  let p: WorktreeProject;
  let bin: string;

  beforeAll(async () => {
    built = await buildCli();
    bin = join(built.dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'kodi'), `#!/bin/sh\nexec "${process.execPath}" "${built.cli}" "$@"\n`);
    chmodSync(join(bin, 'kodi'), 0o755);
    template = await ticketTemplate();
  }, 60_000);
  afterAll(() => {
    built?.clean();
    if (template) rmSync(template, { recursive: true, force: true });
  });
  afterEach(() => p.clean());

  const start = () => {
    p = worktreeProject({ template, cli: built.cli });
  };

  /** Run a script of a text in a shell, its placeholders filled in. */
  function sh(cwd: string, script: string, values: Record<string, string> = {}) {
    let text = script.replaceAll('<key>', 'TASK-0001').replaceAll('slice/TASK', 'slice/task');
    for (const [name, value] of Object.entries(values)) text = text.replaceAll(name, value);
    const r = spawnSync('sh', ['-c', text], {
      cwd,
      encoding: 'utf-8',
      env: {
        ...process.env,
        GIT_DIR: undefined,
        GIT_WORK_TREE: undefined,
        GIT_INDEX_FILE: undefined,
        NODE_OPTIONS: undefined,
        KODI_NO_AUTO_UPDATE: '1',
        PATH: `${bin}:${process.env.PATH}`,
      },
    });
    return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim() };
  }

  /** The one line of a text that opens with `opening`, as it is written there. */
  function shown(path: string, opening: string): string {
    const line = raw(path)
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.startsWith(opening));
    if (!line) throw new Error(`${path} shows no command "${opening}"`);
    return line;
  }

  /** Run a shown command that must succeed; returns what it printed. */
  function run(
    cwd: string,
    path: string,
    opening: string,
    values: Record<string, string> = {},
  ): string {
    const r = sh(cwd, shown(path, opening), values);
    expect({ opening, code: r.code, err: r.code ? r.err : '' }).toEqual({
      opening,
      code: 0,
      err: '',
    });
    return r.out;
  }

  const note = (text: string): string => {
    const path = join(p.base, 'note.md');
    writeFileSync(path, text);
    return path;
  };

  const ticketFile = () => p.ticketFile.split('/').pop()!;

  it('count the findings of a final review, and not the ruling on a blocked fix', () => {
    start();
    const add = 'kodi task-memory <key> add --as session --type notice --about FIX-01';
    expect(raw(BUILD)).toContain(`${add} -f <file>`);
    const verdict = 'VERDICT: blocking';
    expect(raw(JUDGE)).toContain('VERDICT: pass | blocking');
    sh(p.root, `${add} -f ${note(`DEFECTS:\n- app.txt:1 wrong\n${verdict}`)}`);
    sh(p.root, `${add} "Use npm"`);
    const list = sh(p.root, 'kodi task-memory <key> list --type notice --about FIX-01 --json').out;
    const entries = JSON.parse(list) as Array<{ text: string }>;
    expect(entries).toHaveLength(2);
    expect(entries.filter((e) => e.text.includes(verdict))).toHaveLength(1);
  });

  it('take a sub task from its worktree to the ticket branch, doubts and a return included', () => {
    start();
    const at = p.root;
    const memory = 'kodi task-memory <key>';
    run(at, BUILD, `${memory} add --as session --type notice -f <file>`, {
      '<file>': note('Base: main. Complement: none'),
    });
    expect(run(at, BUILD, 'kodi tickets worktree add <key> ST-02')).toContain(p.pathOf('ST-02'));
    run(at, BUILD, 'kodi tickets subtask set <key> ST-02 "in progress"');
    const wt = p.pathOf('ST-02');

    expect(run(wt, ENGINEER, `${memory} list`)).toContain('Base: main');
    expect(run(wt, ENGINEER, `${memory} add --as engineer:ST-02 --type contract --about`)).toBe(
      '#2 recorded',
    );
    run(wt, ENGINEER, `${memory} add --as engineer:ST-02 --type contract --replaces 3`, {
      '--replaces 3': '--replaces 2',
    });
    expect(run(wt, ENGINEER, `${memory} add --as engineer:ST-02 --type doubt`)).toBe('#4 recorded');
    expect(run(at, BUILD, `${memory} list --unanswered`)).toMatch(/^#4 doubt/);

    const four = { '--answers 7': '--answers 4', 'escalate 7': 'escalate 4' };
    expect(run(at, JUDGE, `${memory} list --new --as judge`)).toContain('#4 doubt');
    run(at, JUDGE, `${memory} add --as judge --type answer`, four);
    expect(run(at, BUILD, `${memory} list --unanswered`)).toBe('no entries');
    run(at, JUDGE, `${memory} escalate 7`, four);
    expect(run(at, BUILD, `${memory} list --unanswered --critical`)).toMatch(/^#4 doubt/);
    run(at, BUILD, `${memory} add --as session --type answer`, four);
    expect(run(at, BUILD, `${memory} list --unanswered --critical`)).toBe('no entries');
    expect(run(wt, ENGINEER, `${memory} list --new --as engineer:ST-02`)).toContain('<ruling>');

    const first = p.work('ST-02');
    expect(sh(wt, 'git diff slice/<key>...HEAD').out).toContain('+ST-02');
    run(at, JUDGE, `${memory} add --as judge --type notice --about ST-02`, {
      '<file>': note(`Checked ${first}\n- app.txt:1 wrong`),
    });
    run(at, BUILD, `${memory} add --as session --type decision --about ST-02`, {
      '<their words>': 'simpler',
    });
    const counted = run(at, BUILD, `${memory} list --type notice --type decision`);
    expect(counted.match(/^#\d+ \w+/gm)).toEqual(['#7 notice', '#8 decision']);

    const approved = p.work('ST-02', 'fixed.txt');
    const merge = 'kodi tickets worktree merge <key> ST-02';
    expect(run(at, BUILD, merge, { '<commit>': approved })).toContain('ST-02 → slice/task-0001');
    run(at, BUILD, 'kodi tickets subtask set <key> ST-02 done');
    expect(p.read('fixed.txt')).toBe('ST-02\n');
    expect(existsSync(wt)).toBe(false);
    expect(run(at, BUILD, 'kodi tickets worktree list <key>')).toMatch(/^ST-02 +merged +- +-$/);
    expect(p.git('status', '--porcelain')).toBe(`M ${p.ticketFile.slice(p.top.length + 1)}`);
  });

  it('send a conflict back to its worktree, and the merge enters after it is resolved', () => {
    start();
    p.add('ST-01');
    p.add('ST-02');
    const one = p.work('ST-01', 'app.txt', 'from one\n');
    const two = p.work('ST-02', 'app.txt', 'from two\n');
    expect(p.merge('ST-01', one).code).toBe(0);
    const merge = shown(BUILD, 'kodi tickets worktree merge <key> ST-02');
    const refused = sh(p.root, merge, { '<commit>': two });
    expect(refused).toMatchObject({
      code: 1,
      err: 'ST-02 conflicts with slice/task-0001:\napp.txt',
    });
    expect(p.read('app.txt')).toBe('from one\n');

    const wt = p.pathOf('ST-02');
    expect(sh(wt, shown(ENGINEER, 'git merge slice/<key>')).code).toBe(1);
    const resolved = p.work('ST-02', 'app.txt', 'from one\nfrom two\n');
    expect(sh(p.root, merge, { '<commit>': resolved }).code).toBe(0);
    expect(p.read('app.txt')).toBe('from one\nfrom two\n');
  });

  it('settle a sub task that changed nothing by removing its worktree', () => {
    start();
    const wt = p.add('ST-02');
    const tip = p.gitIn(wt, 'rev-parse', 'HEAD').trim();
    const refused = sh(p.root, shown(BUILD, 'kodi tickets worktree merge <key> ST-02'), {
      '<commit>': tip,
    });
    expect(refused).toMatchObject({ code: 1, err: 'ST-02 has nothing to merge' });
    expect(p.list()).toMatchObject([{ ref: 'ST-02', state: 'open', uncommitted: false }]);
    expect(sh(p.root, 'kodi tickets worktree remove <key> ST-02 --yes').code).toBe(0);
    expect(p.list()).toEqual([]);
  });

  it('write into the ticket, keep it out of the review, fix what blocks and hand off', () => {
    start();
    for (const ref of ['ST-01', 'ST-02', 'ST-03']) {
      p.add(ref);
      expect(p.merge(ref, p.work(ref)).code).toBe(0);
      p.ok('subtask', 'set', 'TASK-0001', ref, 'done', '--yes');
    }

    const script = /```bash\n(G="[\s\S]*?)\n# edit the draft/.exec(raw(BUILD))![1];
    expect(sh(p.root, script)).toMatchObject({ code: 0, err: '' });
    const draft = join(p.top, '.git', 'kodi-draft-TASK-0001.json');
    const accepted = ' (Accepted by the human: opt-in per device)';
    const edited = JSON.parse(readFileSync(draft, 'utf-8'));
    edited.sections.acceptanceCriteria[0] += accepted;
    writeFileSync(draft, JSON.stringify(edited));
    const amend = [
      'G="$(git rev-parse --absolute-git-dir)"',
      shown(BUILD, 'kodi tickets amend <key> -f'),
      shown(BUILD, 'git commit -m "<key>:'),
    ].join(' && ');
    const ticket = p.ticketFile.slice(p.top.length + 1);
    expect(sh(p.root, amend, { '<ticket file>': ticket }).code).toBe(0);
    const text = readFileSync(p.ticketFile, 'utf-8');
    expect(text).toContain(`a user opts in per channel${accepted}`);
    expect(text.match(/\| done \|/g)).toHaveLength(3);

    const review = /(D="[^\n]*)\n\s*(git diff <base>[^\n]*)/.exec(raw(BUILD))!;
    const values = { '<base>': 'main', '<ticket file name>': ticketFile() };
    expect(sh(p.root, `${review[1]}\n${review[2]}`, values)).toMatchObject({ code: 0, err: '' });
    const diff = readFileSync(join(p.top, '.git', 'kodi-review-TASK-0001.diff'), 'utf-8');
    expect(diff.match(/^diff --git a\/(\S+)/gm)).toHaveLength(3);
    expect(diff).not.toContain(ticketFile());

    const findings = /`(kodi task-memory <key> add [^`]*--about FIX-01 -f <file>)`/.exec(
      raw(BUILD),
    )![1];
    expect(sh(p.root, findings, { '<file>': note('VERDICT: blocking') }).out).toBe('#1 recorded');
    expect(sh(p.root, 'kodi tickets worktree add <key> FIX-02 --yes').err).toContain(
      'the next fix of TASK-0001 is FIX-01',
    );
    expect(raw(BUILD)).toContain('`kodi tickets worktree add <key> FIX-01 --yes`');
    p.add('FIX-01');
    expect(p.merge('FIX-01', p.work('FIX-01')).code).toBe(0);

    expect(p.list().every((w) => w.state === 'merged' && !w.branch && !w.path)).toBe(true);
    expect(sh(p.root, 'kodi tickets hand-off <key> --yes').out).toBe('TASK-0001 → To review');
    const log = execFileSync('git', ['-C', p.top, 'log', '--format=%s', 'main..HEAD'], {
      encoding: 'utf-8',
    });
    expect(log.match(/^TASK-0001 (?:ST|FIX)-\d\d: /gm)).toHaveLength(4);
  });
});
