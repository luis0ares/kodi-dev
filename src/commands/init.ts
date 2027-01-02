import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import { stringify as stringifyYaml } from 'yaml';
import {
  ARTIFACT_DESCRIPTIONS,
  ARTIFACT_KINDS,
  artifactPaths,
  loadBoardConfig,
  PROVIDERS,
  stateFilePath,
  type ArtifactKind,
  type ArtifactPaths,
  type BoardConfig,
} from '../config.js';
import { DEFAULT_COLUMNS } from '../providers/azure.js';
import {
  getProjectInfo,
  listBoardColumns,
  listBoards,
  listBranches as listAzureBranches,
  listProjects,
  listTeams,
  normalizeOrgUrl,
  processSupportsIssues,
  type BoardColumn,
  type Runner,
} from '../providers/azure-discovery.js';
import { readlinePrompter, type Prompter } from '../prompt.js';
import { version as KODI_VERSION } from '../../package.json';

const HOOK_COMMAND = 'kodi hook session-start';
const SESSION_MATCHER = 'startup|resume|clear|compact';
const EDIT_MATCHER = 'Edit|Write|MultiEdit';
const QUESTION_MATCHER = 'AskUserQuestion';

interface HookCommand {
  type: string;
  command: string;
  timeout?: number;
  onFailure?: 'block' | 'continue';
}

interface HookEntry {
  matcher?: string;
  hooks: HookCommand[];
}

/**
 * Every hook kodi wires, each a `kodi hook <name>` subcommand. The guards that
 * protect something irreversible fail closed: if the hook itself crashes, the action
 * is blocked rather than let through.
 */
export const KODI_HOOKS: Array<{
  event: string;
  matcher?: string;
  hook: Omit<HookCommand, 'type'>;
}> = [
  { event: 'SessionStart', matcher: SESSION_MATCHER, hook: { command: HOOK_COMMAND } },
  // Scoped checks can take minutes; the default command timeout would cut them off.
  { event: 'Stop', hook: { command: 'kodi hook stop-gate', timeout: 1800 } },
  {
    event: 'PreToolUse',
    matcher: 'Bash',
    hook: { command: 'kodi hook guard-push', onFailure: 'block' },
  },
  {
    event: 'PreToolUse',
    matcher: EDIT_MATCHER,
    hook: { command: 'kodi hook guard-adr', onFailure: 'block' },
  },
  { event: 'PostToolUse', matcher: EDIT_MATCHER, hook: { command: 'kodi hook format' } },
  {
    event: 'PreToolUse',
    matcher: QUESTION_MATCHER,
    hook: { command: 'kodi hook guard-approval', onFailure: 'block' },
  },
  { event: 'PostToolUse', matcher: QUESTION_MATCHER, hook: { command: 'kodi hook approval' } },
];

/** Hooks an older kodi wired and this one no longer has; every init unwires them. */
export const RETIRED_HOOKS = ['kodi hook guard-gate'];

/**
 * Re-assert ONE command hook under `event`, with an optional tool `matcher`. Every
 * existing wiring of that command is stripped first and a fresh entry appended, so a
 * re-run leaves exactly one — carrying the CURRENT matcher and fields — no matter how
 * the old one was written or hand-edited. Hooks for other commands are preserved
 * (including siblings sharing an entry). Returns whether anything changed.
 */
function applyHook(
  settings: { hooks?: Record<string, HookEntry[]> },
  event: string,
  hook: Omit<HookCommand, 'type'>,
  matcher?: string,
): boolean {
  const hooks = (settings.hooks ??= {});
  const before = JSON.stringify(hooks[event] ?? []);
  const entry: HookEntry = { hooks: [{ type: 'command', ...hook }] };
  if (matcher) entry.matcher = matcher;
  const others = (hooks[event] ?? [])
    .map((e) => ({ ...e, hooks: (e.hooks ?? []).filter((h) => h.command !== hook.command) }))
    .filter((e) => e.hooks.length > 0);
  hooks[event] = [...others, entry];
  return JSON.stringify(hooks[event]) !== before;
}

/**
 * Re-assert the kodi SessionStart hook on a settings.json object. init is the
 * "restore the kodi baseline" command, so the hook is rewritten from the current
 * command + matcher on every run rather than skipped when already present.
 */
export function mergeSessionStartHook(settings: Record<string, any>): boolean {
  return applyHook(settings, 'SessionStart', { command: HOOK_COMMAND }, SESSION_MATCHER);
}

/**
 * Re-assert every hook in {@link KODI_HOOKS}, after unwiring the retired ones. Applying
 * one hook moves its entry last,
 * so change is judged on the whole block, not per hook: a re-run over an already
 * current block lands every entry back where it was.
 */
export function mergeHooks(settings: { hooks?: Record<string, HookEntry[]> }): boolean {
  const before = JSON.stringify(settings.hooks ?? {});
  for (const [event, entries] of Object.entries(settings.hooks ?? {})) {
    const kept = entries
      .map((e) => ({
        ...e,
        hooks: (e.hooks ?? []).filter((h) => !RETIRED_HOOKS.includes(h.command)),
      }))
      .filter((e) => e.hooks.length > 0);
    if (kept.length) settings.hooks![event] = kept;
    else delete settings.hooks![event];
  }
  for (const h of KODI_HOOKS) applyHook(settings, h.event, h.hook, h.matcher);
  return JSON.stringify(settings.hooks) !== before;
}

/**
 * The az commands that touch pull requests and board tasks. Each is denied BOTH
 * directly and via the rtk proxy (which rewrites `az …` → `rtk az …`), so the proxy
 * can't be used to slip a board/PR mutation past the direct deny.
 */
const BOARD_CLI_COMMANDS = [
  'az repos pr', // Azure DevOps pull requests
  'az boards', // Azure DevOps boards (work items / tasks)
];

/** Deny a command both directly and through the rtk proxy. */
function denyDirectAndRtk(cmd: string): string[] {
  return [`Bash(${cmd}:*)`, `Bash(rtk ${cmd}:*)`];
}

/**
 * Locked-down default permissions written into a new project's settings.json.
 * kodi IS the sanctioned path for the agent: it proxies az with a validated
 * template, so the agent drives the board THROUGH kodi while the raw az board
 * and PR commands are denied (forcing everything through the validating layer).
 * The one kodi command denied is `kodi init` — a one-time human setup step that
 * would clobber this very config if an agent re-ran it. The rtk-proxied form of
 * each rule is denied too, since rtk rewrites bare commands. Reads of the installed
 * agents/skills are allowed. Rules are Bash/Read prefix patterns.
 */
export const PERMISSION_DENY = [
  ...BOARD_CLI_COMMANDS.flatMap(denyDirectAndRtk),
  ...denyDirectAndRtk('kodi init'), // the one-time human setup command, direct and via rtk
  ...denyDirectAndRtk('kodi upgrade'), // rewrites the same config init does, and the binary
];
/**
 * Rules earlier kits denied. Dropped on re-init: kodi no longer drives a GitHub board,
 * so left in place they would stop an agent using `gh` on a project hosted there.
 */
export const RETIRED_DENY = ['gh pr', 'gh issue', 'gh project'].flatMap(denyDirectAndRtk);
export const PERMISSION_ALLOW = [
  'Read(.claude/agents/**)', // read the installed agents
  'Read(.claude/skills/**)', // read the installed skills
  // kodi is the sanctioned board proxy — allow all of it. `kodi init` stays in the
  // deny list, and deny rules override allow, so every kodi command runs without a
  // prompt EXCEPT init. The rtk-proxied form is allowed for the same reason.
  'Bash(kodi:*)',
  'Bash(rtk kodi:*)',
];

/**
 * Rebuild one rule list: kodi's defaults first, in their canonical order, then every
 * rule kodi does not ship, deduped and in the order the user had them.
 */
function applyRules(existing: unknown, defaults: string[]): string[] {
  const extras = Array.isArray(existing) ? (existing as string[]) : [];
  return [...defaults, ...new Set(extras.filter((r) => !defaults.includes(r)))];
}

/**
 * Re-assert the default permission rules on a settings object. Every init rewrites
 * kodi's own rules from the CURRENT defaults, so a re-run repairs a list that drifted
 * — a rule deleted, duplicated, or reordered by hand comes back exactly once. Rules
 * kodi does not ship are preserved. Returns whether anything changed.
 */
export function mergePermissions(settings: Record<string, any>): boolean {
  const perms = (settings.permissions ??= {});
  const kept = (Array.isArray(perms.deny) ? (perms.deny as string[]) : []).filter(
    (r) => !RETIRED_DENY.includes(r),
  );
  const deny = applyRules(kept, PERMISSION_DENY);
  const allow = applyRules(perms.allow, PERMISSION_ALLOW);
  const changed =
    JSON.stringify(perms.deny ?? []) !== JSON.stringify(deny) ||
    JSON.stringify(perms.allow ?? []) !== JSON.stringify(allow);
  perms.deny = deny;
  perms.allow = allow;
  return changed;
}

/**
 * Environment variables written into a new project's `settings.json`. None today:
 * kodi's roster no longer nests, so the sub-agent spawn depth stays at Claude Code's
 * default. Values are strings — Claude Code reads `env` entries as strings.
 */
export const DEFAULT_ENV: Record<string, string> = {};

/**
 * Env values an earlier kodi wrote. Dropped on re-init only while they still hold
 * kodi's value, so a key the user set on purpose survives.
 */
export const RETIRED_ENV: Record<string, string> = {
  // Lifted for the build-orchestrator → engineer → qa chain, which is gone.
  CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '5',
};

/**
 * Re-assert the default env vars on a settings object. Every key kodi owns is written
 * with the CURRENT default on each init — a hand-edited value IS replaced, since init
 * restores the kodi baseline. A retired key still at kodi's old value is removed. Keys
 * kodi does not ship are left untouched. Returns whether anything changed.
 */
export function mergeEnv(settings: { env?: Record<string, string> }): boolean {
  const env = (settings.env ??= {});
  let changed = false;
  for (const [key, value] of Object.entries(RETIRED_ENV))
    if (env[key] === value) {
      delete env[key];
      changed = true;
    }
  for (const [key, value] of Object.entries(DEFAULT_ENV))
    if (env[key] !== value) {
      env[key] = value;
      changed = true;
    }
  if (!Object.keys(env).length) delete settings.env;
  return changed;
}

/** The packaged assets directory (agents + skills), resolved next to the bundle. */
export function defaultAssetsDir(): string {
  return fileURLToPath(new URL('../assets/', import.meta.url));
}

/**
 * Install one packaged asset at `dest`, replacing whatever is there. EVERY init
 * reinstalls the shipped file — that is how a project picks up the agents, skills and
 * rules of the kodi version it is being re-inited with (and how a locally edited copy
 * is restored). A byte-identical destination is left alone so its mtime is stable and
 * the report stays limited to what actually moved; the returned label says which.
 */
function installFile(src: string, dest: string): 'new' | 'updated' | null {
  const existed = existsSync(dest);
  if (existed && readFileSync(src).equals(readFileSync(dest))) return null;
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  return existed ? 'updated' : 'new';
}

/** Report line for an installed file — an overwrite is flagged, a fresh copy is not. */
function reportLine(path: string, state: 'new' | 'updated'): string {
  return state === 'updated' ? `${path} (updated)` : path;
}

function copyTree(srcRoot: string, destRoot: string, reportBase: string): string[] {
  const written: string[] = [];
  if (!existsSync(srcRoot)) return written;
  const walk = (src: string, dest: string) => {
    for (const entry of readdirSync(src)) {
      const s = join(src, entry);
      const d = join(dest, entry);
      if (statSync(s).isDirectory()) walk(s, d);
      else {
        const state = installFile(s, d);
        if (state) written.push(reportLine(join(reportBase, relative(destRoot, d)), state));
      }
    }
  };
  walk(srcRoot, destRoot);
  return written;
}

/**
 * Copy every `*.md` under `srcRoot` (any depth) into a single flat `destDir`.
 * Agents are organized by phase in the source but installed flat so discovery is
 * independent of project-agent subdirectory scanning. `README.md` files are skipped.
 */
function copyMarkdownFlat(srcRoot: string, destDir: string, reportBase: string): string[] {
  const written: string[] = [];
  if (!existsSync(srcRoot)) return written;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const s = join(dir, entry);
      if (statSync(s).isDirectory()) walk(s);
      else if (entry.endsWith('.md') && entry !== 'README.md') {
        const state = installFile(s, join(destDir, entry));
        if (state) written.push(reportLine(join(reportBase, entry), state));
      }
    }
  };
  walk(srcRoot);
  return written;
}

/**
 * Assets an older kodi shipped that the current version no longer does. Every init
 * DELETES them, because reinstalling the baseline is only half the job: a project
 * upgraded from an older kodi would otherwise keep a retired agent alongside the new
 * roster and the orchestrator could still spawn it. Only paths kodi itself installed
 * are listed here — nothing the user wrote is ever removed.
 */
export const RETIRED_ASSETS = [
  '.claude/agents/backend-tester.md', // merged into backend-engineer
  '.claude/agents/frontend-tester.md', // merged into frontend-engineer
  '.claude/agents/refactor-engineer.md', // became the /kodi-refactor skill
  '.claude/agents/security.md', // became the /kodi-security skill
  '.claude/agents/qa-implementation.md', // renamed to backend-qa, now owned by backend-engineer
  '.claude/agents/qa-visual.md', // renamed to frontend-qa, now owned by frontend-engineer
  // 1.5.0: the hub-and-spoke planning roster and the briefing agents gave way to
  // discover-investigator, discover-writer, plan-writer and tasks-writer.
  '.claude/agents/architect.md',
  '.claude/agents/brand.md',
  '.claude/agents/brief.md',
  '.claude/agents/brownfield-wu.md',
  '.claude/agents/component-engineer.md',
  '.claude/agents/data-engineer.md',
  '.claude/agents/detail.md',
  '.claude/agents/greenfield-wu.md',
  '.claude/agents/phases.md',
  '.claude/agents/qa-planning.md',
  '.claude/agents/researcher.md',
  '.claude/agents/system-architect.md',
  '.claude/agents/ux-lead.md',
  // 1.5.0: the phase skills became the kodi.* commands.
  '.claude/skills/discover',
  '.claude/skills/oplan',
  '.claude/skills/oreplan',
  '.claude/skills/tickets',
  '.claude/skills/retickets',
  '.claude/skills/ticket-start',
  '.claude/skills/security',
  '.claude/skills/refactor',
  // 1.7.0: the build roster folded. The session builds the slice itself; autopilot
  // spawns one engineer per ticket; a read-only reviewer replaces the two QA agents.
  '.claude/agents/build-orchestrator.md',
  '.claude/agents/backend-engineer.md', // merged into engineer
  '.claude/agents/frontend-engineer.md', // merged into engineer
  '.claude/agents/backend-qa.md', // merged into reviewer
  '.claude/agents/frontend-qa.md', // merged into reviewer
  // 1.7.0: enforced by the CLI (set-status Done, pr create's hand-off) instead.
  '.claude/rules/ticket-completion.md',
  // 1.10.0: design moved to planning, as the /kodi-design artifact.
  '.claude/agents/ui-designer.md',
  // 1.9.0: the commands are named kodi-<name> instead of kodi.<name>.
  '.claude/skills/kodi.discover',
  '.claude/skills/kodi.plan',
  '.claude/skills/kodi.clarify',
  '.claude/skills/kodi.tasks',
  '.claude/skills/kodi.build',
  '.claude/skills/kodi.autopilot',
  '.claude/skills/kodi.security',
  '.claude/skills/kodi.refactor',
  // 2.0.0: every piece of work goes through an HLD, the build always reviews, and the
  // reviewer checks security and the refactoring a ticket's code needs.
  '.claude/skills/kodi-followup',
  '.claude/skills/kodi-autopilot',
  '.claude/skills/kodi-security',
  '.claude/skills/kodi-refactor',
  // 2.2.0: each sub task is checked before it enters the ticket branch.
  '.claude/agents/reviewer.md', // replaced by judge
];

/** Delete every retired asset still installed under `root`; returns the report lines. */
function pruneRetiredAssets(root: string): string[] {
  const removed: string[] = [];
  for (const rel of RETIRED_ASSETS) {
    const path = join(root, rel);
    if (!existsSync(path)) continue;
    rmSync(path, { recursive: true, force: true });
    removed.push(`${rel} (removed)`);
  }
  return removed;
}

export interface InstallOptions {
  assetsDir?: string;
  /** The artifact folders to scaffold; a kind left out takes its default. */
  paths?: Partial<ArtifactPaths>;
}

/**
 * Install the kodi harness FILES (hook, agents, skills, rules, docs scaffold).
 * Re-runnable by design: every packaged agent/skill/rule is reinstalled, every
 * `RETIRED_ASSETS` entry is deleted, and kodi's settings.json block (hook,
 * permissions, env) is re-asserted — so re-running init after a kodi upgrade, or to
 * switch provider, brings the project back to the current baseline instead of keeping
 * whatever was installed the first time. Files kodi does not ship, and settings kodi
 * does not own, are never touched.
 */
export function installHarness(root: string, opts: InstallOptions = {}): string[] {
  const assetsDir = opts.assetsDir ?? defaultAssetsDir();
  const claude = join(root, '.claude');
  const changed: string[] = [];

  mkdirSync(claude, { recursive: true });
  const settingsPath = join(claude, 'settings.json');
  const settings: Record<string, any> = existsSync(settingsPath)
    ? JSON.parse(readFileSync(settingsPath, 'utf-8'))
    : {};
  const hookChanged = mergeHooks(settings);
  const permsChanged = mergePermissions(settings);
  const envChanged = mergeEnv(settings);
  if (hookChanged || permsChanged || envChanged) {
    writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf-8');
    const parts = [
      hookChanged ? 'hooks' : null,
      permsChanged ? 'permissions' : null,
      envChanged ? 'env' : null,
    ]
      .filter(Boolean)
      .join(' + ');
    changed.push(`.claude/settings.json (${parts})`);
  }

  changed.push(
    ...copyTree(join(assetsDir, 'skills'), join(claude, 'skills'), '.claude/skills'),
    ...copyMarkdownFlat(join(assetsDir, 'agents'), join(claude, 'agents'), '.claude/agents'),
    ...copyTree(join(assetsDir, 'rules'), join(claude, 'rules'), '.claude/rules'),
    ...pruneRetiredAssets(root),
  );

  const paths = artifactPaths({ paths: opts.paths });
  for (const kind of ARTIFACT_KINDS) mkdirSync(join(root, paths[kind]), { recursive: true });

  return changed;
}

/** Thrown to abort init with a human message; nothing is written after it. */
export class InitAbort extends Error {}

export interface WizardOptions {
  provider?: string;
  /** Non-interactive azure values (skip the matching prompt when provided). */
  org?: string;
  project?: string;
  team?: string;
  board?: string;
  todoColumn?: string;
  inProgressColumn?: string;
  toReviewColumn?: string;
  doneColumn?: string;
  repository?: string;
  /** Non-interactive default PR target branch (skips the branch prompt). */
  prTarget?: string;
  runner?: Runner;
}

/**
 * Choose the default PR target branch. Honors an explicit flag, else lets the user
 * pick from the remote's real branches (main/master/develop surfaced first), else
 * falls back to free text. Best-effort: when the branch list is empty (discovery
 * unavailable) or the environment is non-interactive, it degrades to a sensible
 * default rather than blocking init.
 */
async function pickPrTarget(
  prompter: Prompter,
  branches: string[],
  flag: string | undefined,
): Promise<string> {
  if (flag) return flag;
  const preferred = ['main', 'master', 'develop'].find((b) => branches.includes(b));
  if (branches.length > 0) {
    const ordered = preferred ? [preferred, ...branches.filter((b) => b !== preferred)] : branches;
    try {
      return await prompter.select('Default target branch for pull requests', ordered);
    } catch {
      // non-interactive with real branches → pick the conventional default / first.
      return preferred ?? branches[0];
    }
  }
  return (
    (await prompter.input('Default target branch for pull requests', preferred ?? 'main')) || 'main'
  );
}

/**
 * Interactive board configuration. Returns the config to persist, or throws
 * InitAbort when a required piece is missing (e.g. no To Do column) so the caller
 * can stop init and tell the user what's missing.
 */
export async function configureBoard(
  prompter: Prompter,
  opts: WizardOptions = {},
): Promise<BoardConfig> {
  const provider =
    opts.provider ?? (await prompter.select('Which board provider?', [...PROVIDERS]));
  // Anything past the local branch below runs the azure wizard, so an unknown name
  // has to stop here rather than be configured as azure.
  if (!(PROVIDERS as readonly string[]).includes(provider)) {
    throw new InitAbort(`provider "${provider}" is not supported: use ${PROVIDERS.join(' or ')}.`);
  }

  if (provider === 'local') return { provider: 'local' };

  // Azure DevOps — tickets are always created as Issue work-items.
  const orgInput =
    opts.org ?? (await prompter.input('Azure DevOps organization (name or URL, e.g. acme)'));
  const org = normalizeOrgUrl(orgInput);
  if (!org) throw new InitAbort('missing: organization.');

  let projects: string[];
  try {
    projects = listProjects(org, opts.runner);
  } catch (e) {
    throw new InitAbort(
      `could not list projects for ${org}. Is \`az\` installed and logged in (az login / az devops login)? ${
        e instanceof Error ? e.message : ''
      }`,
    );
  }
  if (projects.length === 0) throw new InitAbort(`no projects found in ${org}.`);

  let project = opts.project;
  if (project) {
    if (!projects.includes(project)) {
      throw new InitAbort(
        `project "${project}" not found in ${org} (found: ${projects.join(', ')}).`,
      );
    }
  } else {
    project = await prompter.select('Select a project', projects);
  }

  // Verify the project is reachable AND its process supports the Issue type.
  const info = getProjectInfo(org, project, opts.runner);
  if (!info) throw new InitAbort(`project "${project}" is not reachable in ${org}.`);
  if (!processSupportsIssues(info.processTemplate)) {
    throw new InitAbort(
      `project "${project}" uses the ${info.processTemplate} process, which has no "Issue" work-item type. ` +
        `kodi creates tickets as Issues — use a Basic-process project (or add the Issue type), then re-run \`kodi init\`.`,
    );
  }

  // An Azure board is a per-TEAM presentation layer over the work-item states: it
  // can show MORE columns than there are states (several columns mapping to the
  // same state, e.g. an "In Progress" and a "To Review" column both on "Doing").
  // kodi therefore drives the board by COLUMN, so discovery lists the real columns
  // the user sees — which first needs the team and board they belong to.
  let team = opts.team;
  if (!team) {
    let teams: string[] = [];
    try {
      teams = listTeams(org, project, opts.runner);
    } catch {
      /* team list unavailable → free-text below */
    }
    team =
      teams.length === 1
        ? teams[0]
        : teams.length > 1
          ? await prompter.select('Select the team that owns the board', teams)
          : await prompter.input('Team that owns the board', `${project} Team`);
  }
  if (!team) throw new InitAbort('missing: team.');

  let board = opts.board;
  if (!board) {
    let boards: string[] = [];
    try {
      boards = listBoards(org, project, team, opts.runner);
    } catch {
      /* boards list unavailable → free-text below */
    }
    // kodi tickets are Issues, so the "Issues" board is the natural default.
    const issuesBoard = boards.find((b) => b.toLowerCase() === 'issues');
    board =
      boards.length === 1
        ? boards[0]
        : issuesBoard
          ? issuesBoard
          : boards.length > 1
            ? await prompter.select('Select the board', boards)
            : await prompter.input('Board name', 'Issues');
  }
  if (!board) throw new InitAbort('missing: board.');

  // Discover the board's columns, in board order (left-to-right, exactly as shown
  // on screen), each with the state it maps to. We never auto-select: the user
  // maps every logical status to one of THEIR columns.
  let boardColumns: BoardColumn[] = [];
  try {
    boardColumns = listBoardColumns(org, project, team, board, opts.runner);
  } catch {
    /* columns API unavailable → fall back to free-text prompts below */
  }
  const columnNames = boardColumns.map((c) => c.name);

  // Pick a column: honor a non-interactive flag, else prompt with the real columns
  // (board order), else free-text when column discovery is unavailable.
  const pick = async (flag: string | undefined, message: string, def: string): Promise<string> => {
    if (flag) return flag;
    if (columnNames.length > 0) return prompter.select(message, columnNames);
    return (await prompter.input(message, def)) || def;
  };

  const columns = {
    todo: await pick(
      opts.todoColumn,
      'To Do column (where new issues are created)',
      DEFAULT_COLUMNS.todo,
    ),
    inProgress: await pick(
      opts.inProgressColumn,
      'In Progress column',
      DEFAULT_COLUMNS.inProgress!,
    ),
    toReview: await pick(opts.toReviewColumn, 'To Review column', DEFAULT_COLUMNS.toReview!),
    done: await pick(opts.doneColumn, 'Done column', DEFAULT_COLUMNS.done!),
  };

  // Record the state each chosen column maps to so runtime moves set a consistent
  // System.State alongside System.BoardColumn. A column absent from discovery maps
  // to itself (a board where the column name IS the state name).
  const stateByColumn = new Map(boardColumns.map((c) => [c.name, c.state]));
  const columnStates: Record<string, string> = {};
  for (const col of [columns.todo, columns.inProgress, columns.toReview, columns.done]) {
    columnStates[col] = stateByColumn.get(col) ?? col;
  }

  const repository =
    opts.repository ??
    ((await prompter.input('Repository name for pull requests', project)) || project);

  // After the board is mapped, offer the repo's real branches as the default PR target.
  let azBranches: string[] = [];
  try {
    azBranches = listAzureBranches(org, project, repository, opts.runner);
  } catch {
    /* branch discovery unavailable → pickPrTarget falls back to free-text */
  }
  const prTarget = await pickPrTarget(prompter, azBranches, opts.prTarget);

  return {
    provider: 'azure',
    organization: org,
    project,
    team,
    board,
    repository,
    columns,
    columnStates,
    prTarget,
  };
}

/**
 * Ask where each kind of artifact is written, one folder at a time, each prefilled
 * with what the project already uses or the default. A folder given as a flag is not
 * asked.
 */
export async function askArtifactPaths(
  prompter: Prompter,
  current: Partial<ArtifactPaths> = {},
  given: Partial<ArtifactPaths> = {},
): Promise<ArtifactPaths> {
  const base = artifactPaths({ paths: current });
  const out = { ...base };
  for (const kind of ARTIFACT_KINDS) {
    if (given[kind]) out[kind] = given[kind]!;
    else {
      const answer = await prompter.input(`Folder for ${ARTIFACT_DESCRIPTIONS[kind]}`, base[kind]);
      out[kind] = answer.trim() || base[kind];
    }
  }
  return artifactPaths({ paths: out });
}

/** Parse repeatable `--path <kind>=<dir>` flags. */
export function parsePathFlags(flags: string[]): Partial<ArtifactPaths> {
  const out: Partial<ArtifactPaths> = {};
  for (const flag of flags) {
    const [kind, ...rest] = flag.split('=');
    const dir = rest.join('=').trim();
    if (!(ARTIFACT_KINDS as readonly string[]).includes(kind) || !dir) {
      throw new InitAbort(
        `--path "${flag}": use <kind>=<folder>, kind one of ${ARTIFACT_KINDS.join(', ')}.`,
      );
    }
    out[kind as ArtifactKind] = dir;
  }
  return out;
}

/** The project's current config, or undefined when there is none (or it cannot be read). */
export function readExistingConfig(root: string): BoardConfig | undefined {
  if (!existsSync(stateFilePath(root))) return undefined;
  try {
    return loadBoardConfig(root);
  } catch {
    return undefined;
  }
}

/** The settings a human sets by hand in the config file, which init never asks about. */
const KEPT_SETTINGS = [
  'worktreesDir',
  'sourceBranch',
  'engineers',
  'worktreeLinks',
  'worktreeCommands',
] as const;

function keptSettings(existing: BoardConfig | undefined): Partial<BoardConfig> {
  return Object.fromEntries(
    KEPT_SETTINGS.filter((k) => existing?.[k] !== undefined).map((k) => [k, existing![k]]),
  );
}

/**
 * The whole of `kodi init` after its flags are read: configure the board, ask the
 * folders, install the harness, write the config with the version that installed it.
 * Settings init does not ask about ({@link KEPT_SETTINGS}) are carried over from the
 * existing config as they are. Returns the report lines.
 */
export async function runInit(
  root: string,
  prompter: Prompter,
  opts: WizardOptions & {
    paths?: Partial<ArtifactPaths>;
    assetsDir?: string;
    /** Keep this board configuration instead of running the board wizard. */
    keepBoard?: boolean;
    /** The version to record; the running kodi by default. */
    kodiVersion?: string;
  } = {},
): Promise<string[]> {
  const existing = readExistingConfig(root);
  const { kodiVersion: _v, paths: _p, ...existingBoard } = existing ?? { provider: 'local' };
  const board = opts.keepBoard && existing ? existingBoard : await configureBoard(prompter, opts);
  const paths = await askArtifactPaths(prompter, existing?.paths, opts.paths);
  const config: BoardConfig = {
    ...board,
    kodiVersion: opts.kodiVersion ?? KODI_VERSION,
    paths,
    ...keptSettings(existing),
  };
  const changed = installHarness(root, {
    paths,
    assetsDir: opts.assetsDir,
  });
  const statePath = writeState(root, config);
  return [
    ...changed,
    `${relative(root, statePath)} (provider: ${config.provider}, kodi ${config.kodiVersion})`,
  ];
}

/** Persist the board config to the project's `.claude/kodi-dev.yaml`. */
export function writeState(root: string, config: BoardConfig): string {
  const path = stateFilePath(root);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, stringifyYaml(config), 'utf-8');
  return path;
}

export function registerInitCommand(program: Command) {
  program
    .command('init')
    .description('Install the kodi harness and configure the board (interactive)')
    .option('-d, --dir <path>', 'target project directory', process.cwd())
    .option('--provider <local|azure>', 'skip the provider prompt')
    .option(
      '--path <kind=folder>',
      `where one kind of artifact is written, skipping its prompt (repeatable; kinds: ${ARTIFACT_KINDS.join(', ')})`,
      (v: string, prev: string[]) => prev.concat([v]),
      [],
    )
    .option('--org <url>', 'azure org URL (non-interactive)')
    .option('--project <name>', 'azure project (non-interactive)')
    .option('--team <name>', 'azure team that owns the board (non-interactive)')
    .option('--board <name>', 'azure board name (non-interactive, default Issues)')
    .option('--todo-column <name>', 'To Do column (non-interactive)')
    .option('--in-progress-column <name>', 'In Progress column')
    .option('--to-review-column <name>', 'To Review column')
    .option('--done-column <name>', 'Done column')
    .option('--repository <name>', 'repository for PRs (azure: name)')
    .option('--pr-target <branch>', 'default target branch for pull requests (non-interactive)')
    .action(async (o) => {
      const root = String(o.dir);

      // Non-TTY + a remote provider without a way to prompt would hang — guard it.
      let provider = o.provider as string | undefined;
      if (!provider && !process.stdin.isTTY) provider = 'local';

      const prompter = readlinePrompter();
      let lines: string[];
      try {
        // The board and the folders are asked FIRST, so an abort leaves the project untouched.
        lines = await runInit(root, prompter, {
          provider,
          paths: parsePathFlags(o.path),
          org: o.org,
          project: o.project,
          team: o.team,
          board: o.board,
          todoColumn: o.todoColumn,
          inProgressColumn: o.inProgressColumn,
          toReviewColumn: o.toReviewColumn,
          doneColumn: o.doneColumn,
          repository: o.repository,
          prTarget: o.prTarget,
        });
      } catch (e) {
        if (e instanceof InitAbort) {
          process.stderr.write(`\nkodi init aborted — ${e.message}\n`);
          process.exitCode = 1;
          return;
        }
        throw e;
      } finally {
        prompter.close();
      }
      process.stdout.write(`\nkodi init: installed\n${renderInstallReport(lines)}`);
    });
}

/** The report init and upgrade both print. */
export function renderInstallReport(lines: string[]): string {
  return (
    `${lines.map((c) => `  + ${c}`).join('\n')}\n\n` +
    `Agents and skills are reinstalled from the packaged assets on every run; files ` +
    `already identical are left as they are.\n` +
    `Hooks wired: ${KODI_HOOKS.map((h) => h.hook.command.replace('kodi hook ', '')).join(', ')}.\n`
  );
}
