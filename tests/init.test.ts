import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  configureBoard,
  DEFAULT_ENV,
  installHarness,
  KODI_HOOKS,
  mergeEnv,
  mergeHooks,
  mergePermissions,
  mergeSessionStartHook,
  PERMISSION_ALLOW,
  PERMISSION_DENY,
  RETIRED_ASSETS,
  writeState,
} from '../src/commands/init.js';
import type { Prompter } from '../src/prompt.js';
import { normalizeOrgUrl, type Runner } from '../src/providers/azure-discovery.js';

const REPO_ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

/** A scripted prompter that returns queued answers in order. */
function scripted(answers: { select?: string[]; input?: string[]; confirm?: boolean[] }): Prompter {
  const s = [...(answers.select ?? [])];
  const i = [...(answers.input ?? [])];
  const c = [...(answers.confirm ?? [])];
  return {
    async select() {
      return s.shift()!;
    },
    async input(_m, def) {
      return i.length ? i.shift()! : (def ?? '');
    },
    async confirm(_m, def) {
      return c.length ? c.shift()! : (def ?? true);
    },
    close() {},
  };
}

interface AzCol {
  name: string;
  columnType: string;
  stateMappings: { Issue: string };
}

/** The user's real EPR-V2 board: 5 columns over 3 states (In Progress + To Review share "Doing"). */
const BOARD_COLUMNS: AzCol[] = [
  { name: 'AI Generated', columnType: 'incoming', stateMappings: { Issue: 'To Do' } },
  { name: 'To Do', columnType: 'inProgress', stateMappings: { Issue: 'To Do' } },
  { name: 'In Progress', columnType: 'inProgress', stateMappings: { Issue: 'Doing' } },
  { name: 'To Review', columnType: 'inProgress', stateMappings: { Issue: 'Doing' } },
  { name: 'Done', columnType: 'outgoing', stateMappings: { Issue: 'Done' } },
];

interface AzOpts {
  template?: string;
  teams?: string[];
  boards?: string[];
  columns?: AzCol[];
  branches?: string[];
}

/** Fake `az`: project list/show, team list, the boards + board-columns invokes, and ref list. */
function fakeAz(o: AzOpts = {}): Runner {
  const template = o.template ?? 'Basic';
  const teams = o.teams ?? ['EPR-V2 Team'];
  const boards = o.boards ?? ['Issues', 'Epics'];
  const columns = o.columns ?? BOARD_COLUMNS;
  return (args) => {
    const has = (s: string) => args.includes(s);
    if (has('team') && has('list'))
      return JSON.stringify({ value: teams.map((name) => ({ name })) });
    if (has('project') && has('list'))
      return JSON.stringify({ value: [{ name: 'Alpha' }, { name: 'Beta' }] });
    if (has('invoke') && has('columns')) return JSON.stringify({ value: columns });
    if (has('invoke') && has('boards'))
      return JSON.stringify({ value: boards.map((name) => ({ name })) });
    if (has('repos') && has('ref') && has('list'))
      return JSON.stringify({
        value: (o.branches ?? []).map((name) => ({ name: `refs/heads/${name}` })),
      });
    return JSON.stringify({ capabilities: { processTemplate: { templateName: template } } });
  };
}

describe('SessionStart hook merge', () => {
  it('adds the hook, is idempotent, and preserves other hooks', () => {
    const settings: Record<string, any> = {
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [] }] },
    };
    expect(mergeSessionStartHook(settings)).toBe(true);
    expect(mergeSessionStartHook(settings)).toBe(false);
    expect(settings.hooks.SessionStart).toHaveLength(1);
    expect(settings.hooks.PreToolUse).toHaveLength(1);
    expect(settings.hooks.SessionStart[0].matcher).toBe('startup|resume|clear|compact');
  });

  it('re-asserts a drifted matcher and never leaves the hook wired twice', () => {
    const settings: Record<string, any> = {
      hooks: {
        SessionStart: [
          { matcher: 'startup', hooks: [{ type: 'command', command: 'kodi hook session-start' }] },
          { hooks: [{ type: 'command', command: 'kodi hook session-start' }] },
        ],
      },
    };
    expect(mergeSessionStartHook(settings)).toBe(true);
    expect(settings.hooks.SessionStart).toHaveLength(1);
    expect(settings.hooks.SessionStart[0].matcher).toBe('startup|resume|clear|compact');
  });

  it('restores the hook the user deleted and keeps a sibling hook in the same entry', () => {
    const settings: Record<string, any> = {
      hooks: {
        SessionStart: [
          {
            matcher: 'startup',
            hooks: [
              { type: 'command', command: 'my-own-hook' },
              { type: 'command', command: 'kodi hook session-start' },
            ],
          },
        ],
      },
    };
    expect(mergeSessionStartHook(settings)).toBe(true);
    expect(settings.hooks.SessionStart).toHaveLength(2);
    expect(settings.hooks.SessionStart[0].hooks).toEqual([
      { type: 'command', command: 'my-own-hook' },
    ]);
    expect(settings.hooks.SessionStart[1].hooks[0].command).toBe('kodi hook session-start');
  });
});

describe('hooks merge', () => {
  it('wires every kodi hook as a `kodi hook <name>` command', () => {
    const settings: Record<string, any> = {};
    expect(mergeHooks(settings)).toBe(true);
    const wired = Object.entries(settings.hooks).flatMap(([event, entries]) =>
      (entries as any[]).flatMap((e) => e.hooks.map((h: any) => [event, e.matcher, h])),
    );
    expect(wired.map(([event, matcher, h]) => `${event} ${matcher ?? '-'} ${h.command}`)).toEqual([
      'SessionStart startup|resume|clear|compact kodi hook session-start',
      'Stop - kodi hook stop-gate',
      'PreToolUse Bash kodi hook guard-push',
      'PreToolUse Edit|Write|MultiEdit kodi hook guard-adr',
      'PreToolUse AskUserQuestion kodi hook guard-approval',
      'PostToolUse Edit|Write|MultiEdit kodi hook format',
      'PostToolUse AskUserQuestion kodi hook approval',
    ]);
    for (const [, , h] of wired) {
      expect(h.type).toBe('command');
      expect(h.command).toMatch(/^kodi hook [a-z-]+$/);
    }
  });

  it('fails closed only on the guards that protect something irreversible', () => {
    const blocking = KODI_HOOKS.filter((h) => h.hook.onFailure === 'block').map(
      (h) => h.hook.command,
    );
    expect(blocking).toEqual([
      'kodi hook guard-push',
      'kodi hook guard-adr',
      'kodi hook guard-approval',
    ]);
  });

  it('wires the approval guard and hook on the question tool only', () => {
    const approval = KODI_HOOKS.filter((h) => /approval/.test(h.hook.command));
    expect(approval.map((h) => [h.event, h.matcher, h.hook.command])).toEqual([
      ['PreToolUse', 'AskUserQuestion', 'kodi hook guard-approval'],
      ['PostToolUse', 'AskUserQuestion', 'kodi hook approval'],
    ]);
  });

  it('adds the approval hooks to an existing settings block and keeps every other entry', () => {
    const mine = { type: 'command', command: 'my-own-check' };
    const settings: Record<string, any> = {
      hooks: {
        PreToolUse: [
          { matcher: 'Bash', hooks: [{ type: 'command', command: 'kodi hook guard-push' }] },
          { matcher: 'AskUserQuestion', hooks: [mine] },
        ],
        PostToolUse: [{ matcher: 'Edit', hooks: [mine] }],
        Notification: [{ hooks: [mine] }],
      },
      model: 'opus',
    };
    expect(mergeHooks(settings)).toBe(true);
    expect(settings.model).toBe('opus');
    expect(settings.hooks.Notification).toEqual([{ hooks: [mine] }]);
    expect(settings.hooks.PreToolUse).toContainEqual({ matcher: 'AskUserQuestion', hooks: [mine] });
    expect(settings.hooks.PostToolUse).toContainEqual({ matcher: 'Edit', hooks: [mine] });
    const wired = (event: string, command: string) =>
      settings.hooks[event].filter((e: any) => e.hooks.some((h: any) => h.command === command));
    expect(wired('PreToolUse', 'kodi hook guard-approval')).toEqual([
      {
        matcher: 'AskUserQuestion',
        hooks: [{ type: 'command', command: 'kodi hook guard-approval', onFailure: 'block' }],
      },
    ]);
    expect(wired('PostToolUse', 'kodi hook approval')).toEqual([
      { matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: 'kodi hook approval' }] },
    ]);
    expect(mergeHooks(settings)).toBe(false);
  });

  it('is idempotent, and keeps a hook the user added', () => {
    const settings: Record<string, any> = {
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'mine' }] }] },
    };
    mergeHooks(settings);
    expect(mergeHooks(settings)).toBe(false);
    expect(settings.hooks.PreToolUse[0].hooks[0].command).toBe('mine');
  });

  it('unwires the full-gate guard an older kodi installed', () => {
    const settings: Record<string, any> = {
      hooks: {
        PreToolUse: [
          { matcher: 'Bash', hooks: [{ type: 'command', command: 'kodi hook guard-gate' }] },
        ],
      },
    };
    expect(mergeHooks(settings)).toBe(true);
    const commands = Object.values(settings.hooks).flatMap((entries) =>
      (entries as any[]).flatMap((e) => e.hooks.map((h: any) => h.command)),
    );
    expect(commands).not.toContain('kodi hook guard-gate');
    expect(commands).toContain('kodi hook guard-push');
  });
});

describe('permissions merge', () => {
  it('adds the deny/allow defaults, is idempotent, and preserves existing rules', () => {
    const settings: Record<string, any> = { permissions: { deny: ['Bash(rm:*)'], allow: [] } };
    expect(mergePermissions(settings)).toBe(true);
    expect(mergePermissions(settings)).toBe(false); // idempotent

    // pre-existing rule kept, plus every default deny/allow present exactly once
    expect(settings.permissions.deny).toContain('Bash(rm:*)');
    for (const rule of PERMISSION_DENY) {
      expect(settings.permissions.deny.filter((r: string) => r === rule)).toHaveLength(1);
    }
    for (const rule of PERMISSION_ALLOW) {
      expect(settings.permissions.allow.filter((r: string) => r === rule)).toHaveLength(1);
    }
  });

  it("drops the gh rules an earlier kit denied, keeping the project's own", () => {
    const settings = {
      permissions: { deny: ['Bash(gh pr:*)', 'Bash(rtk gh issue:*)', 'Bash(rm -rf:*)'] },
    };
    mergePermissions(settings);
    expect(settings.permissions.deny).not.toContain('Bash(gh pr:*)');
    expect(settings.permissions.deny).not.toContain('Bash(rtk gh issue:*)');
    expect(settings.permissions.deny).toContain('Bash(rm -rf:*)');
    expect(settings.permissions.deny).toContain('Bash(az boards:*)');
  });

  it('denies az PR + board commands and only `kodi init`, allows reading agents/skills', () => {
    expect(PERMISSION_DENY).toEqual(
      expect.arrayContaining(['Bash(az repos pr:*)', 'Bash(az boards:*)', 'Bash(kodi init:*)']),
    );
    // kodi is the sanctioned proxy — only `kodi init` is denied, never all of kodi
    expect(PERMISSION_DENY).not.toContain('Bash(kodi:*)');
    expect(PERMISSION_DENY).not.toContain('Bash(rtk kodi:*)');
    expect(PERMISSION_ALLOW).toEqual(
      expect.arrayContaining(['Read(.claude/agents/**)', 'Read(.claude/skills/**)']),
    );
  });

  it('allows all kodi commands (direct + rtk) while init stays denied — deny wins', () => {
    expect(PERMISSION_ALLOW).toEqual(expect.arrayContaining(['Bash(kodi:*)', 'Bash(rtk kodi:*)']));
    // the broad allow and the narrow init-deny coexist; deny precedence blocks init
    expect(PERMISSION_DENY).toEqual(
      expect.arrayContaining(['Bash(kodi init:*)', 'Bash(rtk kodi init:*)']),
    );
  });

  it('denies the rtk-proxied form of every board/PR + kodi-init command too', () => {
    // rtk rewrites `az …` → `rtk az …`, so each direct deny must have an rtk twin
    for (const direct of PERMISSION_DENY) {
      if (direct.startsWith('Bash(rtk ')) continue;
      const rtkForm = direct.replace('Bash(', 'Bash(rtk ');
      expect(PERMISSION_DENY).toContain(rtkForm);
    }
    expect(PERMISSION_DENY).toEqual(
      expect.arrayContaining([
        'Bash(rtk az repos pr:*)',
        'Bash(rtk az boards:*)',
        'Bash(rtk kodi init:*)',
      ]),
    );
  });

  it('restores rules the user deleted and de-duplicates kodi rules on re-init', () => {
    const settings: Record<string, any> = {
      permissions: {
        // kodi's own list drifted: one rule dropped, another duplicated
        deny: [PERMISSION_DENY[1], PERMISSION_DENY[1], 'Bash(rm:*)'],
        allow: ['Bash(pnpm test:*)'],
      },
    };
    expect(mergePermissions(settings)).toBe(true);
    expect(settings.permissions.deny).toEqual([...PERMISSION_DENY, 'Bash(rm:*)']);
    expect(settings.permissions.allow).toEqual([...PERMISSION_ALLOW, 'Bash(pnpm test:*)']);
    expect(mergePermissions(settings)).toBe(false); // stable once re-asserted
  });

  it('seeds permissions from an empty settings object', () => {
    const settings: Record<string, any> = {};
    expect(mergePermissions(settings)).toBe(true);
    expect(settings.permissions.deny).toEqual(PERMISSION_DENY);
    expect(settings.permissions.allow).toEqual(PERMISSION_ALLOW);
  });
});

describe('env merge', () => {
  it('ships no env var: the roster does not nest, so the spawn depth stays default', () => {
    expect(DEFAULT_ENV).toEqual({});
    const settings: Record<string, any> = {};
    expect(mergeEnv(settings)).toBe(false);
    expect(settings.env).toBeUndefined();
  });

  it('removes the spawn depth an earlier kodi raised, and leaves other keys alone', () => {
    const settings: Record<string, any> = {
      env: { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '5', FOO: 'bar' },
    };
    expect(mergeEnv(settings)).toBe(true);
    expect(settings.env).toEqual({ FOO: 'bar' });
    expect(mergeEnv(settings)).toBe(false);
  });

  it('keeps a spawn depth the user set to a value kodi never wrote', () => {
    const settings: Record<string, any> = { env: { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '1' } };
    expect(mergeEnv(settings)).toBe(false);
    expect(settings.env.CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH).toBe('1');
  });
});

describe('installHarness (files only)', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kodi-init-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('installs the hook, agents, skills and docs scaffold (no board file)', () => {
    installHarness(dir, { assetsDir: REPO_ASSETS });
    expect(existsSync(join(dir, '.claude/settings.json'))).toBe(true);
    // the settings file carries the pre-configured permission rules
    const settings = JSON.parse(readFileSync(join(dir, '.claude/settings.json'), 'utf-8'));
    expect(settings.permissions.deny).toEqual(expect.arrayContaining(PERMISSION_DENY));
    expect(settings.permissions.allow).toEqual(expect.arrayContaining(PERMISSION_ALLOW));
    // no env block: the spawn depth stays at Claude Code's default
    expect(settings.env).toBeUndefined();
    // the SessionStart hook is wired
    expect(settings.hooks.SessionStart[0].hooks[0].command).toBe('kodi hook session-start');
    for (const a of ['discover-writer', 'plan-writer', 'tasks-writer', 'engineer', 'reviewer']) {
      expect(existsSync(join(dir, '.claude/agents', `${a}.md`))).toBe(true);
    }
    for (const a of ['build-orchestrator', 'backend-engineer', 'frontend-qa', 'ui-designer'])
      expect(existsSync(join(dir, '.claude/agents', `${a}.md`))).toBe(false);
    for (const sk of [
      'kodi-discover',
      'kodi-reconciliate',
      'kodi-plan',
      'kodi-clarify',
      'kodi-tasks',
      'kodi-build',
      'kodi-design',
      'kodi-cli',
    ]) {
      expect(existsSync(join(dir, '.claude/skills', sk, 'SKILL.md'))).toBe(true);
    }
    // every law the completion rule stated is enforced by the CLI now
    expect(existsSync(join(dir, '.claude/rules/ticket-completion.md'))).toBe(false);
    // only the two folders kodi writes to are scaffolded
    expect(existsSync(join(dir, 'docs/artifacts'))).toBe(true);
    expect(existsSync(join(dir, 'docs/hld'))).toBe(true);
    expect(existsSync(join(dir, 'docs/adr'))).toBe(false);
    expect(existsSync(join(dir, 'docs/tickets'))).toBe(false);
    // the board state file is NOT written by installHarness (the wizard writes it)
    expect(existsSync(join(dir, '.claude/kodi-dev.yaml'))).toBe(false);
  });

  it('reinstalls edited agents and skills on a re-run, reporting them as updated', () => {
    installHarness(dir, { assetsDir: REPO_ASSETS });
    const agent = join(dir, '.claude/agents/plan-writer.md');
    const skill = join(dir, '.claude/skills/kodi-tasks/SKILL.md');
    const reviewer = join(dir, '.claude/agents/reviewer.md');
    const pristine = [agent, skill, reviewer].map((f) => readFileSync(f, 'utf-8'));
    for (const f of [agent, skill, reviewer]) writeFileSync(f, 'stale local edit\n', 'utf-8');

    const changed = installHarness(dir, { assetsDir: REPO_ASSETS });

    // every packaged asset is copied again, whatever was in its place
    expect([agent, skill, reviewer].map((f) => readFileSync(f, 'utf-8'))).toEqual(pristine);
    expect(changed).toEqual(
      expect.arrayContaining([
        '.claude/agents/plan-writer.md (updated)',
        join('.claude/skills/kodi-tasks', 'SKILL.md') + ' (updated)',
        '.claude/agents/reviewer.md (updated)',
      ]),
    );
    // …and only those three moved — untouched files are not re-reported
    expect(changed).toHaveLength(3);
  });

  it('deletes agents a previous kodi version shipped and this one retired', () => {
    installHarness(dir, { assetsDir: REPO_ASSETS });
    // an older kodi left these behind; the current roster no longer references them
    for (const rel of RETIRED_ASSETS) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), 'old kodi agent\n', 'utf-8');
    }

    const changed = installHarness(dir, { assetsDir: REPO_ASSETS });

    for (const rel of RETIRED_ASSETS) expect(existsSync(join(dir, rel))).toBe(false);
    expect(changed).toEqual(RETIRED_ASSETS.map((rel) => `${rel} (removed)`));
    // …and a project that never had them is not reported on
    expect(installHarness(dir, { assetsDir: REPO_ASSETS })).toEqual([]);
  });

  it('reports nothing when a re-run finds every asset already current', () => {
    installHarness(dir, { assetsDir: REPO_ASSETS });
    expect(installHarness(dir, { assetsDir: REPO_ASSETS })).toEqual([]);
  });

  it('restores kodi settings.json defaults that were edited away', () => {
    installHarness(dir, { assetsDir: REPO_ASSETS });
    const settingsPath = join(dir, '.claude/settings.json');
    writeFileSync(
      settingsPath,
      JSON.stringify({
        permissions: { deny: [], allow: ['Bash(pnpm test:*)'] },
        env: { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '5' },
      }),
      'utf-8',
    );

    const changed = installHarness(dir, { assetsDir: REPO_ASSETS });

    const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    expect(settings.permissions.deny).toEqual(PERMISSION_DENY);
    expect(settings.permissions.allow).toEqual([...PERMISSION_ALLOW, 'Bash(pnpm test:*)']);
    expect(settings.env).toBeUndefined();
    expect(settings.hooks.SessionStart[0].hooks[0].command).toBe('kodi hook session-start');
    expect(changed).toEqual(
      expect.arrayContaining(['.claude/settings.json (hooks + permissions + env)']),
    );
  });
});

describe('normalizeOrgUrl', () => {
  it('expands a bare org name, a host path, and passes full URLs through', () => {
    expect(normalizeOrgUrl('acme')).toBe('https://dev.azure.com/acme');
    expect(normalizeOrgUrl('dev.azure.com/acme')).toBe('https://dev.azure.com/acme');
    expect(normalizeOrgUrl('https://dev.azure.com/acme/')).toBe('https://dev.azure.com/acme');
    expect(normalizeOrgUrl('  ')).toBe('');
  });
});

describe('configureBoard wizard', () => {
  it('configures the local provider without asking for a key prefix', async () => {
    const cfg = await configureBoard(scripted({ select: ['local'], input: ['MYPROJ'] }));
    expect(cfg).toEqual({ provider: 'local' });
  });

  it('configures azure by BOARD COLUMN — offers all 5 real columns, records column→state', async () => {
    // The user's board shows 5 columns over 3 states; the wizard offers every real
    // column (In Progress and To Review are DISTINCT here though both map to "Doing").
    // Team auto-selects (only one) and the "Issues" board is the default.
    const cfg = await configureBoard(
      scripted({
        select: ['azure', 'Beta', 'To Do', 'In Progress', 'To Review', 'Done'],
        input: ['https://dev.azure.com/acme', 'MyRepo'],
      }),
      { runner: fakeAz() },
    );
    expect(cfg.provider).toBe('azure');
    expect(cfg.organization).toBe('https://dev.azure.com/acme');
    expect(cfg.project).toBe('Beta');
    expect(cfg.team).toBe('EPR-V2 Team');
    expect(cfg.board).toBe('Issues');
    expect(cfg.repository).toBe('MyRepo');
    expect(cfg.columns).toEqual({
      todo: 'To Do',
      inProgress: 'In Progress',
      toReview: 'To Review',
      done: 'Done',
    });
    // Each chosen column carries the System.State it maps to — the whole point: two
    // distinct columns ("In Progress", "To Review") both resolve to state "Doing".
    expect(cfg.columnStates).toEqual({
      'To Do': 'To Do',
      'In Progress': 'Doing',
      'To Review': 'Doing',
      Done: 'Done',
    });
  });

  it('prompts for the team when a project has more than one', async () => {
    const cfg = await configureBoard(
      scripted({
        select: ['azure', 'Beta', 'Team B', 'To Do', 'In Progress', 'To Review', 'Done'],
        input: ['https://dev.azure.com/acme', 'MyRepo'],
      }),
      { runner: fakeAz({ teams: ['Team A', 'Team B'] }) },
    );
    expect(cfg.team).toBe('Team B');
  });

  it('configures azure non-interactively from flags (incl. team + board)', async () => {
    const cfg = await configureBoard(scripted({}), {
      provider: 'azure',
      org: 'https://dev.azure.com/acme',
      project: 'Beta',
      team: 'EPR-V2 Team',
      board: 'Issues',
      todoColumn: 'To Do',
      inProgressColumn: 'In Progress',
      toReviewColumn: 'To Review',
      doneColumn: 'Done',
      repository: 'MyRepo',
      runner: fakeAz(),
    });
    expect(cfg.project).toBe('Beta');
    expect(cfg.team).toBe('EPR-V2 Team');
    expect(cfg.columns?.toReview).toBe('To Review');
    expect(cfg.columnStates?.['To Review']).toBe('Doing');
  });

  it('aborts when a flagged project is not in the org', async () => {
    await expect(
      configureBoard(scripted({}), {
        provider: 'azure',
        org: 'https://dev.azure.com/acme',
        project: 'Ghost',
        runner: fakeAz(),
      }),
    ).rejects.toThrow(/not found/);
  });

  it('aborts azure when the process has no Issue type (Agile)', async () => {
    await expect(
      configureBoard(
        scripted({ select: ['azure', 'Beta'], input: ['https://dev.azure.com/acme'] }),
        {
          runner: fakeAz({ template: 'Agile' }),
        },
      ),
    ).rejects.toThrow(/Issue/);
  });

  it('aborts azure when the organization URL is missing', async () => {
    await expect(
      configureBoard(scripted({ select: ['azure'], input: [''] }), { runner: fakeAz() }),
    ).rejects.toThrow(/organization/);
  });

  it('azure: after mapping columns, offers the repo branches and saves the chosen prTarget', async () => {
    const cfg = await configureBoard(
      scripted({
        // …provider, project, 4 columns, then the PR target branch
        select: ['azure', 'Beta', 'To Do', 'In Progress', 'To Review', 'Done', 'release/next'],
        input: ['https://dev.azure.com/acme', 'MyRepo'],
      }),
      { runner: fakeAz({ branches: ['main', 'release/next'] }) },
    );
    expect(cfg.prTarget).toBe('release/next');
  });

  it('azure: defaults prTarget to "main" when branch discovery returns nothing', async () => {
    const cfg = await configureBoard(
      scripted({
        select: ['azure', 'Beta', 'To Do', 'In Progress', 'To Review', 'Done'],
        input: ['https://dev.azure.com/acme', 'MyRepo'],
      }),
      { runner: fakeAz() }, // no branches → free-text fallback → default
    );
    expect(cfg.prTarget).toBe('main');
  });

  it('azure: honors --pr-target non-interactively (no branch prompt)', async () => {
    const cfg = await configureBoard(scripted({}), {
      provider: 'azure',
      org: 'https://dev.azure.com/acme',
      project: 'Beta',
      team: 'EPR-V2 Team',
      board: 'Issues',
      todoColumn: 'To Do',
      inProgressColumn: 'In Progress',
      toReviewColumn: 'To Review',
      doneColumn: 'Done',
      repository: 'MyRepo',
      prTarget: 'develop',
      runner: fakeAz({ branches: ['main', 'develop'] }),
    });
    expect(cfg.prTarget).toBe('develop');
  });
});

describe('configureBoard — unsupported provider', () => {
  it('stops rather than running the azure wizard for a name it does not know', async () => {
    await expect(configureBoard(scripted({}), { provider: 'github' })).rejects.toThrow(
      /provider "github" is not supported: use local or azure/,
    );
  });
});

describe('writeState', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kodi-state-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('writes .claude/kodi-dev.yaml', () => {
    const p = writeState(dir, { provider: 'local' });
    expect(p).toContain('.claude/kodi-dev.yaml');
    const yaml = readFileSync(p, 'utf-8');
    expect(yaml).toContain('provider: local');
  });
});
