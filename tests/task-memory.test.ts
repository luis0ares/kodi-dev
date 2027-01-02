import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'tsup';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addEntry,
  deleteTaskMemory,
  listEntries,
  ticketsWithMemory,
  type MemoryEntry,
} from '../src/task-memory.js';
import { gitRepo } from './helpers/git-repo.js';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const REPO = fileURLToPath(new URL('..', import.meta.url));
const TICKETS = join('docs', 'hld', '0001-notifications', 'tickets');

interface Ran {
  code: number | null;
  stdout: string;
  stderr: string;
}

// The CLI is built once from the sources, so every command below is a real process.
let built: string;
let cli: string;
let dir: string;

const env = (over: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  ...process.env,
  GIT_DIR: undefined,
  GIT_WORK_TREE: undefined,
  NODE_OPTIONS: undefined,
  KODI_NO_AUTO_UPDATE: '1',
  ...over,
});

function kodiIn(cwd: string, args: string[], over?: NodeJS.ProcessEnv): Ran {
  const r = spawnSync(process.execPath, [cli, 'task-memory', ...args], {
    cwd,
    env: env(over),
    encoding: 'utf-8',
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Run a script in its own process, without waiting for it here. */
function start(args: string[], cwd = dir): Promise<Ran> {
  return new Promise((done) => {
    const child = execFile(
      process.execPath,
      args,
      { cwd, env: env(), encoding: 'utf-8' },
      (_, stdout, stderr) => done({ code: child.exitCode, stdout, stderr }),
    );
  });
}

const memory = (...args: string[]) => kodiIn(dir, ['TASK-0001', ...args]);
const git = (...args: string[]) =>
  execFileSync('git', ['-C', dir, ...args], { encoding: 'utf-8', env: env() });
const file = (key = 'task-0001') => join(dir, '.git', 'kodi', 'task-memory', `${key}.sqlite`);

/** Record an entry that must be accepted; returns its number. */
function add(as: string, type: string, text: string, ...options: string[]): number {
  const r = memory('add', '--as', as, '--type', type, ...options, text);
  expect(r).toMatchObject({ code: 0, stderr: '' });
  return Number(/^#(\d+) recorded\n$/.exec(r.stdout)![1]);
}

function list(...args: string[]): MemoryEntry[] {
  const r = memory('list', '--json', ...args);
  expect(r).toMatchObject({ code: 0, stderr: '' });
  return JSON.parse(r.stdout);
}
const numbers = (...args: string[]) => list(...args).map((e) => e.number);

beforeAll(async () => {
  built = mkdtempSync(join(tmpdir(), 'kodi-task-memory-cli-'));
  symlinkSync(join(REPO, 'node_modules'), join(built, 'node_modules'), 'junction');
  await build({
    config: false,
    silent: true,
    entry: {
      index: join(REPO, 'src', 'index.ts'),
      'task-memory': join(REPO, 'src', 'task-memory.ts'),
    },
    format: ['esm'],
    target: 'node24',
    external: ['node:sqlite'],
    outDir: join(built, 'dist'),
    outExtension: () => ({ js: '.mjs' }),
  });
  cli = join(built, 'dist', 'index.mjs');
}, 60_000);
afterAll(() => rmSync(built, { recursive: true, force: true }));

beforeEach(() => {
  dir = realpathSync(gitRepo('# Project\n'));
  mkdirSync(join(dir, '.claude'));
  writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
  mkdirSync(join(dir, TICKETS), { recursive: true });
  for (const key of ['task-0001', 'task-0002']) {
    writeFileSync(join(dir, TICKETS, `${key}-opt-in.md`), '# Opt-in\n');
  }
  git('add', '.');
  git('commit', '-q', '-m', 'tickets');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('recording', { timeout: 30_000 }, () => {
  it('numbers the entries of each ticket from 1 and creates its memory with the first', () => {
    expect(existsSync(file())).toBe(false);
    expect(add('engineer:ST-02', 'decision', 'Use a queue')).toBe(1);
    expect(add('judge', 'notice', 'Returned', '--about', 'ST-02')).toBe(2);
    expect(existsSync(file())).toBe(true);
    const other = kodiIn(dir, ['task-2', 'add', '--as', 'session', '--type', 'notice', 'Hi']);
    expect(other.stdout).toBe('#1 recorded\n');
    expect(readdirSync(join(dir, '.git', 'kodi', 'task-memory')).sort()).toEqual([
      'task-0001.sqlite',
      'task-0002.sqlite',
    ]);
  });

  it('keeps every type and field as given, and the text whole', () => {
    const text = 'Robert\'); DROP TABLE entries;--\n\n  "é" \\ | `x`\n#9 answer  session';
    writeFileSync(join(dir, 'text.md'), `${text}\n`);
    const before = Date.now();
    const r = memory('add', '--as', 'engineer:FIX-01', '--type', 'contract', '-f', 'text.md');
    expect(r.stdout).toBe('#1 recorded\n');
    add('session', 'decision', 'B', '--about', 'WHOLE');
    add('judge', 'doubt', 'C', '--about', 'FIX-01', '--critical');
    add('session', 'answer', 'D', '--answers', '3');
    add('engineer:WHOLE', 'notice', 'E');
    const entries = list();
    expect(entries.map((e) => e.type)).toEqual([
      'contract',
      'decision',
      'doubt',
      'answer',
      'notice',
    ]);
    const { recorded_at, ...first } = entries[0];
    expect(first).toEqual({
      number: 1,
      type: 'contract',
      author: 'engineer:FIX-01',
      text,
      about: null,
      answers: null,
      replaces: null,
      critical: false,
      unanswered: false,
      answered_by: null,
      replaced_by: null,
    });
    expect(Date.parse(recorded_at)).toBeGreaterThanOrEqual(before);
    expect(entries[2]).toMatchObject({ about: 'FIX-01', critical: true, answered_by: 4 });
    expect(entries[3]).toMatchObject({ answers: 3, author: 'session' });
  });

  it('add and escalate print the entry with --json', () => {
    const added = memory('add', '--json', '--as', 'judge', '--type', 'doubt', 'Port?');
    expect(JSON.parse(added.stdout)).toEqual(list()[0]);
    const escalated = memory('escalate', '1', '--as', 'judge', '--json');
    expect(JSON.parse(escalated.stdout)).toMatchObject({ number: 1, critical: true });
  });

  it('answers a doubt, and the latest answer holds', () => {
    add('engineer:ST-02', 'doubt', 'Which port?');
    expect(numbers('--unanswered')).toEqual([1]);
    add('judge', 'answer', '8080', '--answers', '1');
    expect(numbers('--unanswered')).toEqual([]);
    add('judge', 'answer', '9090', '--answers', '#1');
    expect(list()[0]).toMatchObject({ unanswered: false, answered_by: 3 });
  });

  it('a critical doubt is answered by the session alone', () => {
    add('engineer:ST-02', 'doubt', 'Drop the table?');
    expect(memory('escalate', '1', '--as', 'judge')).toEqual({
      code: 0,
      stdout: '#1 is critical\n',
      stderr: '',
    });
    for (const as of ['judge', 'engineer:ST-01']) {
      const r = memory('add', '--as', as, '--type', 'answer', '--answers', '1', 'Yes');
      expect(r).toEqual({
        code: 1,
        stdout: '',
        stderr: "#1 is critical: only the human's ruling answers it, recorded by the session\n",
      });
    }
    expect(numbers('--unanswered', '--critical')).toEqual([1]);
    add('session', 'answer', 'No', '--answers', '1');
    expect(numbers('--unanswered', '--critical')).toEqual([]);
  });

  it('a doubt escalated after the judge answered it waits for the ruling again', () => {
    add('engineer:ST-02', 'doubt', 'Drop the table?');
    add('judge', 'answer', 'Yes', '--answers', '1');
    memory('escalate', '1', '--as', 'judge');
    expect(numbers('--unanswered', '--critical')).toEqual([1]);
    add('session', 'answer', 'No', '--answers', '1');
    expect(list()[0]).toMatchObject({ unanswered: false, answered_by: 3 });
  });

  it('shows what a contract replaces, along the chain', () => {
    add('engineer:ST-02', 'contract', 'v1');
    add('engineer:ST-02', 'contract', 'v2', '--replaces', '1');
    add('engineer:ST-02', 'contract', 'v3', '--replaces', '2');
    add('judge', 'decision', 'd1');
    add('judge', 'decision', 'd2', '--replaces', '4');
    expect(list().map((e) => [e.replaces, e.replaced_by])).toEqual([
      [null, 2],
      [1, 3],
      [2, null],
      [null, 5],
      [4, null],
    ]);
  });
});

describe('refusals', { timeout: 30_000 }, () => {
  const as = ['--as', 'judge'];
  const AUTHOR = '--as must be session, judge or engineer:<ref>';
  const ABOUT = '--about must be ST-NN, FIX-NN or WHOLE';

  beforeEach(() => {
    const author = 'engineer:ST-01';
    addEntry(dir, 'TASK-0001', { author, type: 'contract', text: 'v1' });
    addEntry(dir, 'TASK-0001', { author, type: 'contract', text: 'v2', replaces: 1 });
    addEntry(dir, 'TASK-0001', { author, type: 'doubt', text: 'Which port?' });
  });

  it.each<[string, string[]]>([
    [AUTHOR, ['add', '--type', 'notice', 'x']],
    [AUTHOR, ['add', '--as', 'reviewer', '--type', 'notice', 'x']],
    [AUTHOR, ['add', '--as', 'engineer:', '--type', 'notice', 'x']],
    [AUTHOR, ['add', '--as', 'engineer:ST-1', '--type', 'notice', 'x']],
    [AUTHOR, ['escalate', '3']],
    [AUTHOR, ['list', '--new']],
    ['--author must be session, judge or engineer:<ref>', ['list', '--author', 'engineer']],
    [
      '"idea" is not an entry type: decision, contract, doubt, answer, notice',
      ['add', ...as, '--type', 'idea', 'x'],
    ],
    [
      '"idea" is not an entry type: decision, contract, doubt, answer, notice',
      ['list', '--type', 'idea'],
    ],
    ['add needs --type: decision, contract, doubt, answer, notice', ['add', ...as, 'x']],
    ['add takes one --type', ['add', ...as, '--type', 'notice', '--type', 'doubt', 'x']],
    ['an entry needs its text', ['add', ...as, '--type', 'notice']],
    ['an entry needs its text', ['add', ...as, '--type', 'notice', ' \n']],
    ['give the text or -f <file>, not both', ['add', ...as, '--type', 'notice', '-f', 'a', 'x']],
    ['an answer needs --answers <number>', ['add', ...as, '--type', 'answer', 'x']],
    ['#2 is not a doubt of TASK-0001', ['add', ...as, '--type', 'answer', '--answers', '2', 'x']],
    ['#9 is not a doubt of TASK-0001', ['add', ...as, '--type', 'answer', '--answers', '9', 'x']],
    [
      '--answers needs the number of an entry, not "x"',
      ['add', ...as, '--type', 'answer', '--answers', 'x', 'x'],
    ],
    ['#1 is not a doubt of TASK-0001', ['escalate', '1', ...as]],
    ['#9 is not a doubt of TASK-0001', ['escalate', '9', ...as]],
    ['escalate needs the number of a doubt', ['escalate', ...as]],
    ['#1 was already replaced by #2', ['add', ...as, '--type', 'contract', '--replaces', '1', 'x']],
    [
      '#2 cannot be replaced: it is a contract',
      ['add', ...as, '--type', 'decision', '--replaces', '2', 'x'],
    ],
    [
      '#9 is not an entry of TASK-0001',
      ['add', ...as, '--type', 'contract', '--replaces', '9', 'x'],
    ],
    [
      '--replaces does not apply to a doubt',
      ['add', ...as, '--type', 'doubt', '--replaces', '3', 'x'],
    ],
    [
      '--answers does not apply to a notice',
      ['add', ...as, '--type', 'notice', '--answers', '3', 'x'],
    ],
    [
      '--critical does not apply to an answer',
      ['add', ...as, '--type', 'answer', '--answers', '3', '--critical', 'x'],
    ],
    [ABOUT, ['add', ...as, '--type', 'notice', '--about', 'ST-1', 'x']],
    [ABOUT, ['list', '--about', 'all']],
    ['--unanswered does not apply to add', ['add', ...as, '--type', 'notice', '--unanswered', 'x']],
    ['on list, --as goes with --new: filter with --author', ['list', ...as]],
    ['list takes no "3": use its filters', ['list', '3']],
  ])('%s', (message, args) => {
    const before = readFileSync(file());
    expect(memory(...args)).toEqual({ code: 1, stdout: '', stderr: `${message}\n` });
    expect(readFileSync(file()).equals(before)).toBe(true);
  });

  it('a text file that cannot be read', () => {
    const r = memory('add', ...as, '--type', 'notice', '-f', 'nope.md');
    expect(r).toMatchObject({ code: 1, stdout: '' });
    expect(r.stderr).toContain('cannot read the text nope.md: ');
  });

  it('a ticket that does not exist, or a key that is no ticket', () => {
    for (const key of ['TASK-0009', 'HLD-0001', '../../config', 'task-0001.sqlite']) {
      const r = kodiIn(dir, [key, 'add', ...as, '--type', 'notice', 'x']);
      expect(r).toEqual({ code: 1, stdout: '', stderr: `ticket ${key} not found\n` });
    }
    expect(readdirSync(join(dir, '.git', 'kodi', 'task-memory'))).toEqual(['task-0001.sqlite']);
  });

  it('a folder that is no git repository', () => {
    const plain = realpathSync(mkdtempSync(join(tmpdir(), 'kodi-plain-')));
    try {
      expect(kodiIn(plain, ['TASK-0001', 'list'])).toEqual({
        code: 1,
        stdout: '',
        stderr: `${plain} is not a git repository: task memory is kept in its git directory\n`,
      });
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });

  it('a refused first entry leaves no memory behind', () => {
    const r = kodiIn(dir, ['TASK-0002', 'add', ...as, '--type', 'answer', '--answers', '1', 'x']);
    expect(r).toMatchObject({ code: 1, stderr: '#1 is not a doubt of TASK-0002\n' });
    expect(kodiIn(dir, ['TASK-0002', 'escalate', '1', ...as]).stderr).toBe(
      '#1 is not a doubt of TASK-0002\n',
    );
    expect(existsSync(file('task-0002'))).toBe(false);
  });
});

describe('reading', { timeout: 30_000 }, () => {
  it('says when there is nothing, and creates nothing', () => {
    expect(memory('list')).toEqual({ code: 0, stdout: 'no entries\n', stderr: '' });
    expect(list('--new', '--as', 'judge')).toEqual([]);
    expect(existsSync(join(dir, '.git', 'kodi'))).toBe(false);
  });

  it('prints a line per entry on what it is and where it stands, then its text', () => {
    add('engineer:ST-02', 'doubt', 'Which port?\n\n#9 answer  session', '--about', 'ST-02');
    memory('escalate', '1', '--as', 'judge');
    add('judge', 'contract', 'v1');
    add('judge', 'contract', 'v2', '--replaces', '2');
    add('engineer:ST-02', 'doubt', 'Which host?');
    add('judge', 'answer', 'localhost', '--answers', '4');
    const { stdout } = memory('list');
    expect(stdout.replace(/\d{4}-\d\d-\d\d \d\d:\d\d/g, 'DATE')).toBe(
      [
        '#1 doubt  engineer:ST-02  about ST-02  DATE  critical, unanswered',
        '  Which port?',
        '',
        '  #9 answer  session',
        '',
        '#2 contract  judge  DATE  replaced by #3',
        '  v1',
        '',
        '#3 contract  judge  DATE  replaces #2',
        '  v2',
        '',
        '#4 doubt  engineer:ST-02  DATE  answered by #5',
        '  Which host?',
        '',
        '#5 answer  judge  DATE  answers #4',
        '  localhost',
        '',
      ].join('\n'),
    );
    expect(memory('list', '--type', 'notice').stdout).toBe('no entries\n');
  });

  it('applies every filter given together', () => {
    add('engineer:ST-01', 'doubt', 'a', '--about', 'ST-01');
    add('engineer:ST-02', 'doubt', 'b', '--about', 'ST-02', '--critical');
    add('judge', 'notice', 'c', '--about', 'ST-02');
    add('judge', 'answer', 'd', '--answers', '1');
    add('session', 'decision', 'e');
    expect(numbers()).toEqual([1, 2, 3, 4, 5]);
    expect(numbers('--type', 'notice', '--type', 'answer')).toEqual([3, 4]);
    expect(numbers('--author', 'judge', '--author', 'session')).toEqual([3, 4, 5]);
    expect(numbers('--about', 'ST-02')).toEqual([2, 3]);
    expect(numbers('--unanswered')).toEqual([2]);
    expect(numbers('--critical')).toEqual([2]);
    expect(numbers('--type', 'notice', '--author', 'judge', '--about', 'ST-02')).toEqual([3]);
    expect(numbers('--type', 'notice', '--author', 'session')).toEqual([]);
  });

  it('--new prints what each author has not read, an escalation too', () => {
    const fresh = (as: string, ...args: string[]) => numbers('--new', '--as', as, ...args);
    add('engineer:ST-02', 'doubt', 'a');
    add('judge', 'notice', 'b');
    expect(fresh('judge')).toEqual([1, 2]);
    expect(fresh('judge')).toEqual([]);
    numbers();
    numbers('--author', 'engineer:ST-02');
    expect(fresh('engineer:ST-02')).toEqual([1, 2]);

    memory('escalate', '1', '--as', 'engineer:ST-02');
    expect(fresh('judge')).toEqual([1]);
    memory('escalate', '1', '--as', 'engineer:ST-02');
    expect(fresh('judge')).toEqual([]);
    add('session', 'answer', 'c', '--answers', '1');
    expect(fresh('judge')).toEqual([3]);
    expect(fresh('engineer:ST-02')).toEqual([1, 3]);
  });

  it('--new with a filter never skips what the filter hid', () => {
    const fresh = (...args: string[]) => numbers('--new', '--as', 'judge', ...args);
    add('session', 'contract', 'a');
    add('session', 'notice', 'b');
    add('session', 'contract', 'c');
    expect(fresh('--type', 'contract')).toEqual([1, 3]);
    expect(fresh()).toEqual([2, 3]);
    expect(fresh()).toEqual([]);
  });
});

describe('where the memory lives', { timeout: 30_000 }, () => {
  it('is one file for every worktree, which git never shows, pushes or clones', () => {
    const tree = join(dir, '.git', 'trees', 'st-02');
    git('worktree', 'add', '-q', '-b', 'st-02', tree);
    add('session', 'decision', 'from the checkout');
    const sub = join(tree, 'docs');
    const r = kodiIn(sub, ['TASK-0001', 'add', '--as', 'judge', '--type', 'notice', 'from it']);
    expect(r).toEqual({ code: 0, stdout: '#2 recorded\n', stderr: '' });
    expect(kodiIn(tree, ['TASK-0001', 'list']).stdout).toBe(memory('list').stdout);
    expect(numbers()).toEqual([1, 2]);

    expect(git('status', '--porcelain', '--ignored')).toBe('');
    expect(git('-C', tree, 'status', '--porcelain', '--ignored')).toBe('');
    const clone = join(dir, '.git', 'clone');
    git('clone', '-q', '--no-local', dir, clone);
    expect(existsSync(join(clone, '.git', 'kodi'))).toBe(false);
    expect(kodiIn(clone, ['TASK-0001', 'list']).stdout).toBe('no entries\n');
  });

  it('refuses a file that is no memory, and leaves it as it is', () => {
    add('judge', 'notice', 'a');
    writeFileSync(file(), 'not a database, and long enough to be read as one\n'.repeat(20));
    const before = readFileSync(file());
    for (const args of [['list'], ['add', '--as', 'judge', '--type', 'notice', 'x']]) {
      const r = memory(...args);
      expect(r).toMatchObject({ code: 1, stdout: '' });
      expect(r.stderr).toBe(
        `cannot read the memory of TASK-0001 at ${file()}: file is not a database\n`,
      );
    }
    expect(readFileSync(file()).equals(before)).toBe(true);
  });

  it('refuses a memory written by a newer kodi, and leaves it as it is', () => {
    add('judge', 'notice', 'a');
    const db = new DatabaseSync(file());
    db.exec('PRAGMA user_version = 2');
    db.close();
    const before = readFileSync(file());
    for (const args of [['list'], ['add', '--as', 'judge', '--type', 'notice', 'x']]) {
      expect(memory(...args)).toEqual({
        code: 1,
        stdout: '',
        stderr: 'the memory of TASK-0001 was written by a newer kodi: run kodi update\n',
      });
    }
    expect(readFileSync(file()).equals(before)).toBe(true);
  });

  it('--json stays clean when the runtime warns that SQLite is experimental', () => {
    add('judge', 'notice', 'a');
    const preload = join(built, 'warns.mjs');
    writeFileSync(
      preload,
      `const load = process.getBuiltinModule;
       process.getBuiltinModule = (id) => {
         if (id === 'node:sqlite') {
           process.emitWarning('SQLite is an experimental feature', 'ExperimentalWarning');
           process.emitWarning('another warning', 'OtherWarning');
         }
         return load.call(process, id);
       };`,
    );
    const r = kodiIn(dir, ['TASK-0001', 'list', '--json'], {
      NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
    });
    expect(JSON.parse(r.stdout)).toHaveLength(1);
    expect(r.stderr).not.toContain('experimental');
    expect(r.stderr).toContain('another warning');
  });
});

describe('several processes at once', { timeout: 120_000 }, () => {
  it('commands that race to create the memory each record their entry', async () => {
    const ran = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        start([
          cli,
          'task-memory',
          'TASK-0001',
          'add',
          '--as',
          'judge',
          '--type',
          'notice',
          `${i}`,
        ]),
      ),
    );
    expect(ran.map((r) => [r.code, r.stderr])).toEqual(ran.map(() => [0, '']));
    const printed = ran.map((r) => Number(/^#(\d+) recorded\n$/.exec(r.stdout)![1]));
    expect(printed.sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
    expect(
      list()
        .map((e) => Number(e.text))
        .sort((a, b) => a - b),
    ).toEqual(Array.from({ length: 12 }, (_, i) => i));
  });

  it('loses no entry, and a reader beside the writers sees each one once', async () => {
    const WRITERS = 6;
    const EACH = 25;
    const script = join(built, 'agent.mjs');
    writeFileSync(
      script,
      `import { addEntry, listNewEntries } from ${JSON.stringify(
        pathToFileURL(join(built, 'dist', 'task-memory.mjs')).href,
      )};
       const [root, role, count] = process.argv.slice(2);
       if (role === 'reader') {
         const seen = [];
         while (seen.length < Number(count)) {
           seen.push(...listNewEntries(root, 'TASK-0001', 'judge').map((e) => e.number));
           await new Promise((next) => setTimeout(next, 5));
         }
         console.log(JSON.stringify(seen));
       } else {
         for (let i = 0; i < Number(count); i++) {
           addEntry(root, 'TASK-0001', {
             author: 'engineer:' + role, type: 'notice', text: role + ' ' + i + ' ' + 'x'.repeat(5000),
           });
         }
       }`,
    );
    const total = WRITERS * EACH;
    const [reader, ...writers] = await Promise.all([
      start([script, dir, 'reader', String(total)]),
      ...Array.from({ length: WRITERS }, (_, i) =>
        start([script, dir, `ST-0${i + 1}`, String(EACH)]),
      ),
    ]);
    expect([reader, ...writers].map((r) => [r.code, r.stderr])).toEqual(
      [reader, ...writers].map(() => [0, '']),
    );
    const entries = list();
    expect(entries.map((e) => e.number)).toEqual(Array.from({ length: total }, (_, i) => i + 1));
    for (let w = 1; w <= WRITERS; w++) {
      const own = entries.filter((e) => e.author === `engineer:ST-0${w}`).map((e) => e.text);
      expect(own).toEqual(
        Array.from({ length: EACH }, (_, i) => `ST-0${w} ${i} ${'x'.repeat(5000)}`),
      );
    }
    expect(JSON.parse(reader.stdout)).toEqual(entries.map((e) => e.number));
  });

  it('a writer killed at any moment loses no entry it had printed, and leaves none cut', async () => {
    const script = join(built, 'killed.mjs');
    writeFileSync(
      script,
      `import { writeSync } from 'node:fs';
       import { addEntry } from ${JSON.stringify(
         pathToFileURL(join(built, 'dist', 'task-memory.mjs')).href,
       )};
       const text = 'x'.repeat(200000);
       for (;;) {
         const e = addEntry(process.argv[2], 'TASK-0001', { author: 'judge', type: 'notice', text });
         writeSync(1, e.number + '\\n');
       }`,
    );
    let printed = 0;
    for (let round = 0; round < 5; round++) {
      const writer = spawn(process.execPath, [script, dir], { cwd: dir, env: env() });
      let output = '';
      await new Promise<void>((done) => {
        writer.stdout.on('data', (chunk) => {
          output += String(chunk);
          if (output.split('\n').length > 3 + round) writer.kill('SIGKILL');
        });
        writer.on('close', () => done());
      });
      printed = Number(output.trim().split('\n').at(-1));
      const entries = listEntries(dir, 'TASK-0001');
      expect(entries.length).toBeGreaterThanOrEqual(printed);
      expect(entries.map((e) => e.number)).toEqual(entries.map((_, i) => i + 1));
      expect(entries.every((e) => e.text.length === 200000)).toBe(true);
    }
    expect(printed).toBeGreaterThan(5);
  });

  it('waits for a busy memory, and gives up after 5 seconds with nothing recorded', async () => {
    add('judge', 'notice', 'a');
    const args = [cli, 'task-memory', 'TASK-0001', 'add', '--as', 'judge', '--type', 'notice', 'b'];
    const holder = new DatabaseSync(file());
    try {
      holder.exec('BEGIN IMMEDIATE');
      const since = Date.now();
      expect(await start(args)).toEqual({
        code: 1,
        stdout: '',
        stderr: 'the memory of TASK-0001 is busy: try again\n',
      });
      expect(Date.now() - since).toBeGreaterThanOrEqual(4900);

      const waiting = start(args);
      await new Promise((next) => setTimeout(next, 1000));
      holder.exec('ROLLBACK');
      expect(await waiting).toEqual({ code: 0, stdout: '#2 recorded\n', stderr: '' });
    } finally {
      holder.close();
    }
  });
});

describe('deleting a memory', { timeout: 30_000 }, () => {
  it('removes the file of that ticket with its side files, and says if there was one', () => {
    add('judge', 'notice', 'a');
    kodiIn(dir, ['TASK-0002', 'add', '--as', 'judge', '--type', 'notice', 'b']);
    for (const suffix of ['-journal', '-wal', '-shm']) writeFileSync(file() + suffix, '');
    expect(deleteTaskMemory(dir, 'task-1')).toBe(true);
    expect(readdirSync(join(dir, '.git', 'kodi', 'task-memory'))).toEqual(['task-0002.sqlite']);
    expect(deleteTaskMemory(dir, 'TASK-0001')).toBe(false);
    expect(listEntries(dir, 'TASK-0001')).toEqual([]);
    expect(add('judge', 'notice', 'again')).toBe(1);
  });

  it('does nothing for a key that is no ticket, or outside a repository', () => {
    add('judge', 'notice', 'a');
    expect(deleteTaskMemory(dir, '../task-memory/task-0001')).toBe(false);
    expect(deleteTaskMemory(resolve(built), 'TASK-0001')).toBe(false);
    expect(numbers()).toEqual([1]);
  });

  it('knows which tickets have a memory, and takes no other file for one', () => {
    expect(ticketsWithMemory(dir)).toEqual([]);
    for (const key of ['TASK-0002', 'TASK-0001']) {
      kodiIn(dir, [key, 'add', '--as', 'judge', '--type', 'notice', 'x']);
    }
    writeFileSync(`${file()}-wal`, '');
    writeFileSync(join(file(), '..', 'notes.txt'), '');
    expect(ticketsWithMemory(dir)).toEqual(['TASK-0001', 'TASK-0002']);
    expect(ticketsWithMemory(resolve(built))).toEqual([]);
  });

  it('names a memory that cannot be deleted', () => {
    mkdirSync(join(file(), 'held'), { recursive: true });
    expect(() => deleteTaskMemory(dir, 'TASK-0001')).toThrow(
      /^the memory of TASK-0001 could not be deleted: ./,
    );
    expect(existsSync(file())).toBe(true);
  });
});
