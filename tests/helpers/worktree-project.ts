import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { LocalTicketProvider } from '../../src/providers/local.js';
import { AUTHOR, initRepo, specProject } from './spec-project.js';
import { draftWithSubTasks } from './ticket-draft.js';

export interface Ran {
  code: number | null;
  signal: string | null;
  stdout: string;
  stderr: string;
}

const env = (over: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv => ({
  ...process.env,
  GIT_DIR: undefined,
  GIT_WORK_TREE: undefined,
  GIT_INDEX_FILE: undefined,
  NODE_OPTIONS: undefined,
  KODI_NO_AUTO_UPDATE: '1',
  ...over,
});

const subTask = (id: string, dependsOn: string[] = []) => ({
  id,
  subTask: `Build part ${id.slice(3)}`,
  dependsOn,
  status: 'todo',
});

/**
 * A project folder, in no repository, with TASK-0001 (ST-01 and ST-02 free, ST-03 after
 * ST-01) and TASK-0002. Copied for each test, because building it takes a while.
 */
export async function ticketTemplate(): Promise<string> {
  const p = specProject();
  p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [p.approvedHld()] });
  p.approve('PRD-0001');
  const provider = new LocalTicketProvider(p.dir);
  const tasks = [subTask('ST-01'), subTask('ST-02'), subTask('ST-03', ['ST-01'])];
  for (const name of ['Channel opt-in', 'Another ticket']) {
    await provider.create(draftWithSubTasks(tasks, { name }), { hld: 'HLD-0001', author: AUTHOR });
  }
  rmSync(join(p.dir, '.git'), { recursive: true });
  return p.dir;
}

/** A git that kills the kodi that called it, right before or after the step it is told. */
const CRASHING_GIT = `#!/bin/sh
case " $* " in
  *"$CRASH_STEP"*)
    [ "$CRASH_WHEN" = after ] && "$REAL_GIT" "$@"
    kill -9 "$PPID"
    exit 1 ;;
esac
exec "$REAL_GIT" "$@"
`;

/** A git that runs a script once, right before the first step it is told. */
const INTERRUPTED_GIT = `#!/bin/sh
case " $* " in
  *"$STEP"*) [ -e "$ONCE" ] || { : > "$ONCE"; sh -c "$MEANWHILE"; } ;;
esac
exec "$REAL_GIT" "$@"
`;

export interface ProjectOptions {
  template: string;
  /** The built kodi. */
  cli: string;
  /** Lines added to the config file. */
  config?: string;
  /** The folder of the repository that holds the project; the repository itself by default. */
  folder?: string;
}

/**
 * A started ticket in a temporary repository: the main checkout is on `slice/task-0001`,
 * with everything committed and an ignored `.env`. Every kodi command is a real process.
 */
export function worktreeProject({ template, cli, config = '', folder = '' }: ProjectOptions) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'kodi-worktrees-')));
  const top = join(base, 'repo');
  const root = join(top, folder);
  mkdirSync(root, { recursive: true });
  cpSync(template, root, { recursive: true });
  initRepo(top);

  const gitIn = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf-8', env: env(), stdio: 'pipe' });
  const git = (...args: string[]) => gitIn(top, ...args).trim();
  /** Run kodi with `script` in place of git; the real one is `$REAL_GIT`. */
  const kodiWithGit = (script: string, args: string[], over: NodeJS.ProcessEnv): Ran => {
    const bin = mkdtempSync(join(base, 'bin-'));
    const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf-8' }).trim();
    write(join(bin, 'git'), script);
    chmodSync(join(bin, 'git'), 0o755);
    return kodiIn(root, args, {
      PATH: `${bin}:${process.env.PATH}`,
      REAL_GIT: real,
      ONCE: join(bin, 'once'),
      ...over,
    });
  };
  const write = (path: string, text: string) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  const kodiIn = (cwd: string, args: string[], over: NodeJS.ProcessEnv = {}): Ran => {
    const r = spawnSync(process.execPath, [cli, 'tickets', ...args], {
      cwd,
      env: env(over),
      encoding: 'utf-8',
    });
    return { code: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr };
  };
  const kodi = (...args: string[]) => kodiIn(root, args);
  const ok = (...args: string[]) => {
    const r = kodi(...args);
    if (r.code !== 0) throw new Error(`kodi ${args.join(' ')}: ${r.code} ${r.stderr}`);
    return r.stdout;
  };

  write(join(root, '.claude', 'kodi-dev.yaml'), `provider: local\n${config}`);
  write(join(top, '.gitignore'), '.env\n.claude/worktrees/\n');
  write(join(root, 'app.txt'), 'one\ntwo\nthree\n');
  write(join(root, '.env'), 'SECRET=1\n');
  git('add', '.');
  git('commit', '-q', '-m', 'init');
  ok('start', 'TASK-0001', '--yes');
  git('commit', '-q', '-am', 'start');

  const pathOf = (ref: string) =>
    join(root, '.claude', 'worktrees', `subtask-task-0001-${ref.toLowerCase()}`);
  const ticketFolder = join(root, 'docs', 'hld', '0001-notifications', 'tickets');

  return {
    base,
    top,
    root,
    git,
    gitIn,
    write,
    kodi,
    kodiIn,
    ok,
    pathOf,
    branchOf: (ref: string) => `subtask/task-0001-${ref.toLowerCase()}`,
    /** The ticket file, in the main checkout. */
    ticketFile: join(
      ticketFolder,
      readdirSync(ticketFolder).find((f) => f.startsWith('task-0001'))!,
    ),
    read: (path: string) => readFileSync(join(root, path), 'utf-8'),
    /** Cut the worktree of `ref`; returns its project root. */
    add: (ref: string): string => {
      ok('worktree', 'add', 'TASK-0001', ref, '--yes');
      return join(pathOf(ref), folder);
    },
    /** Write a file in the worktree of `ref` and commit it there; returns the commit. */
    work: (ref: string, path = `${ref}.txt`, text = `${ref}\n`): string => {
      const at = join(pathOf(ref), folder);
      write(join(at, path), text);
      gitIn(at, 'add', '.');
      gitIn(at, 'commit', '-q', '-m', `work on ${ref}`);
      return gitIn(at, 'rev-parse', 'HEAD').trim();
    },
    merge: (ref: string, commit: string, ...more: string[]) =>
      kodi('worktree', 'merge', 'TASK-0001', ref, '--commit', commit, '--yes', ...more),
    list: (cwd = root) => {
      const r = kodiIn(cwd, ['worktree', 'list', 'TASK-0001', '--json']);
      return JSON.parse(r.stdout) as Array<Record<string, unknown>>;
    },
    hook: (name: string, script: string) => {
      const path = join(top, '.git', 'hooks', name);
      write(path, `#!/bin/sh\n${script}\n`);
      chmodSync(path, 0o755);
    },
    /** Run kodi and kill it right before or after the git call holding `step`. */
    crash: (when: 'before' | 'after', step: string, ...args: string[]): Ran =>
      kodiWithGit(CRASHING_GIT, args, { CRASH_STEP: step, CRASH_WHEN: when }),
    /** Run kodi, and a shell script once, in the project, before the git call holding `step`. */
    meanwhile: (step: string, script: string, ...args: string[]): Ran =>
      kodiWithGit(INTERRUPTED_GIT, args, { STEP: step, MEANWHILE: script }),
    /** Run several kodi commands at once, and wait for all; returns what each printed on stderr. */
    together: (...runs: string[][]): string[] => {
      const out = mkdtempSync(join(base, 'out-'));
      const line = (args: string[], i: number) =>
        `"${process.execPath}" "${cli}" tickets ${args.join(' ')} >/dev/null 2>"${out}/${i}" &`;
      const script = `${runs.map(line).join('\n')}\nwait`;
      execFileSync('sh', ['-c', script], { cwd: root, env: env() });
      return runs.map((_, i) => readFileSync(join(out, String(i)), 'utf-8'));
    },
    /** What nothing may change: branches, worktrees, index, files and the ticket branch. */
    snapshot: () =>
      [
        git('for-each-ref'),
        git('worktree', 'list', '--porcelain'),
        git('status', '--porcelain', '--untracked-files=all'),
        git('diff', 'HEAD'),
        git('diff', '--cached'),
      ].join('\n---\n'),
    clean: () => rmSync(base, { recursive: true, force: true }),
  };
}

export type WorktreeProject = ReturnType<typeof worktreeProject>;
