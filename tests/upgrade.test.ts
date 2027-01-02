import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { Command } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orchestratorBootstrap } from '../src/bootstrap.js';
import { sessionContext } from '../src/commands/hook.js';
import {
  askArtifactPaths,
  parsePathFlags,
  PERMISSION_DENY,
  runInit,
} from '../src/commands/init.js';
import {
  isV1Project,
  registerUpgradeCommand,
  renderMigration,
  upgradeProject,
} from '../src/commands/upgrade.js';
import { hldRoot, nextId, scanArtifacts } from '../src/spec/store.js';
import {
  artifactPaths,
  DEFAULT_ARTIFACT_PATHS,
  LEGACY_ARTIFACT_PATHS,
  legacyArtifactPaths,
} from '../src/config.js';
import type { Prompter } from '../src/prompt.js';
import { specProject } from './helpers/spec-project.js';
import { version } from '../package.json';

const ASSETS = fileURLToPath(new URL('../assets/', import.meta.url));

/** Answers inputs in order and records what was asked; select always answers `local`. */
function scripted(inputs: string[] = []) {
  const asked: Array<[string, string | undefined]> = [];
  const prompter: Prompter = {
    async select() {
      return 'local';
    },
    async input(message, def) {
      asked.push([message, def]);
      return inputs.length ? inputs.shift()! : (def ?? '');
    },
    async confirm(_m, def) {
      return def ?? true;
    },
    close() {},
  };
  return { prompter, asked };
}

let dir: string;
const config = () =>
  parseYaml(readFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'utf-8')) as Record<string, any>;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kodi-upgrade-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('artifact folders', () => {
  it('default under docs/, and a configured one wins', () => {
    expect(artifactPaths()).toEqual(DEFAULT_ARTIFACT_PATHS);
    expect(artifactPaths({ paths: { hld: 'specs/hld/', design: './mockups' } })).toEqual({
      hld: 'specs/hld',
      design: 'mockups',
    });
  });

  it('holds only the design and hld folders, whatever an old config still names', () => {
    expect(Object.keys(DEFAULT_ARTIFACT_PATHS)).toEqual(['design', 'hld']);
    expect(artifactPaths({ paths: { prd: 'specs/prd', tickets: 'work/tickets' } })).toEqual(
      DEFAULT_ARTIFACT_PATHS,
    );
  });

  it('asks every folder, each prefilled', async () => {
    const { prompter, asked } = scripted(['', 'specs/hld']); // design kept, hld changed
    const paths = await askArtifactPaths(prompter);
    expect(asked.map(([, def]) => def)).toEqual(Object.values(DEFAULT_ARTIFACT_PATHS));
    expect(paths.hld).toBe('specs/hld');
  });

  it('does not ask a folder given as a flag', async () => {
    const { prompter, asked } = scripted();
    const paths = await askArtifactPaths(prompter, {}, parsePathFlags(['hld=arch/hld']));
    expect(paths.hld).toBe('arch/hld');
    expect(asked.some(([m]) => m.includes('HLD'))).toBe(false);
  });

  it('refuses a --path that names no kind', () => {
    expect(() => parsePathFlags(['specs=x'])).toThrow(/kind one of/);
    expect(() => parsePathFlags(['prd=specs/prd'])).toThrow(/kind one of/);
  });

  it('reads the folders of a project not yet upgraded from 1.x', () => {
    expect(legacyArtifactPaths()).toEqual(LEGACY_ARTIFACT_PATHS);
    expect(legacyArtifactPaths({ paths: { adr: './arch/' } }).adr).toBe('arch');
    expect(legacyArtifactPaths({ paths: { tickets: 'work/tickets' } }).tickets).toBe(
      'work/tickets',
    );
  });
});

describe('init', () => {
  it('records the kodi version and the folders, and scaffolds them', async () => {
    const { prompter } = scripted(['', 'specs/hld']); // design kept, hld changed
    await runInit(dir, prompter, { provider: 'local', assetsDir: ASSETS });
    const cfg = config();
    expect(cfg.kodiVersion).toBe(version);
    expect(cfg.paths).toEqual({ design: 'docs/artifacts', hld: 'specs/hld' });
    expect(cfg.prefix).toBeUndefined();
    expect(existsSync(join(dir, 'specs', 'hld'))).toBe(true);
    expect(existsSync(join(dir, 'docs', 'hld'))).toBe(false);
    expect(existsSync(join(dir, 'docs', 'prd'))).toBe(false);
  });

  it('keeps what it does not ask about, even a value that is not valid', async () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(
      join(dir, '.claude', 'kodi-dev.yaml'),
      'provider: local\nworktreesDir: wt\nsourceBranch: develop\nengineers: 0\n' +
        'worktreeLinks: [.env, cfg]\nworktreeCommands: [npm ci]\npaths:\n  hld: h\n',
    );
    const { prompter, asked } = scripted();
    await runInit(dir, prompter, { provider: 'local', assetsDir: ASSETS });
    expect(config()).toMatchObject({
      worktreesDir: 'wt',
      sourceBranch: 'develop',
      engineers: 0,
      worktreeLinks: ['.env', 'cfg'],
      worktreeCommands: ['npm ci'],
    });
    expect(asked.filter(([m]) => /engineer|worktree/i.test(m))).toEqual([]);
    expect(asked.find(([m]) => m.includes('one folder per HLD'))?.[1]).toBe('h');
  });

  it('denies upgrade to agents, as it does init', () => {
    expect(PERMISSION_DENY).toEqual(expect.arrayContaining(['Bash(kodi upgrade:*)']));
  });
});

describe('upgrade', () => {
  const seed = (yaml: string) => {
    mkdirSync(join(dir, '.claude', 'agents'), { recursive: true });
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), yaml);
  };

  it('reinstalls everything, keeps the config and records the new version', async () => {
    seed('provider: local\nkodiVersion: 2.0.0\nworktreesDir: wt\npaths:\n  hld: specs\n');
    for (const retired of ['build-orchestrator', 'reviewer']) {
      writeFileSync(join(dir, '.claude', 'agents', `${retired}.md`), 'changed by hand\n');
    }
    const { prompter, asked } = scripted();
    const out = await upgradeProject(dir, '9.9.9', prompter, { assetsDir: ASSETS });
    expect(out).toMatchObject({ kind: 'upgraded', from: '2.0.0', to: '9.9.9' });
    expect(out.kind === 'upgraded' && out.migration).toBeUndefined();
    expect(asked).toEqual([]);
    // every folder kind is written out, the ones the project lacked at their default
    expect(config()).toEqual({
      provider: 'local',
      kodiVersion: '9.9.9',
      worktreesDir: 'wt',
      paths: { design: 'docs/artifacts', hld: 'specs' },
    });
    expect(out.kind === 'upgraded' && out.lines).toContain(
      'paths.design: docs/artifacts (new folder, default)',
    );
    expect(existsSync(join(dir, '.claude', 'agents', 'engineer.md'))).toBe(true);
    expect(existsSync(join(dir, '.claude', 'agents', 'judge.md'))).toBe(true);
    for (const retired of ['build-orchestrator', 'reviewer']) {
      expect(existsSync(join(dir, '.claude', 'agents', `${retired}.md`))).toBe(false);
    }
    expect(out.kind === 'upgraded' && out.lines).toContain('.claude/agents/reviewer.md (removed)');
    expect(existsSync(join(dir, '.claude', 'settings.json'))).toBe(true);
  });

  it('merges the approval hooks into existing settings, keeping every other entry', async () => {
    seed('provider: local\nkodiVersion: 2.0.0\n');
    const settingsPath = join(dir, '.claude', 'settings.json');
    const mine = { matcher: 'Bash', hooks: [{ type: 'command', command: 'my-own-check' }] };
    writeFileSync(
      settingsPath,
      JSON.stringify({ hooks: { PreToolUse: [mine] }, permissions: { allow: ['Bash(ls:*)'] } }),
    );
    await upgradeProject(dir, '9.9.9', scripted().prompter, { assetsDir: ASSETS });
    const settings = JSON.parse(readFileSync(settingsPath, 'utf-8'));
    expect(settings.hooks.PreToolUse).toContainEqual(mine);
    expect(settings.permissions.allow).toContain('Bash(ls:*)');
    const on = (event: string) =>
      (settings.hooks[event] as any[])
        .filter((e) => e.matcher === 'AskUserQuestion')
        .flatMap((e) => e.hooks.map((h: any) => h.command));
    expect(on('PreToolUse')).toEqual(['kodi hook guard-approval']);
    expect(on('PostToolUse')).toEqual(['kodi hook approval']);
  });

  it.each(['kodiVersion: 2.0.0\n', ''])(
    'keeps the engineers and the worktree keys, and never asks them (%j)',
    async (recorded) => {
      const keys = { engineers: 2, worktreeLinks: [], worktreeCommands: ['npm ci'] };
      seed(
        `provider: local\n${recorded}engineers: 2\nworktreeLinks: []\nworktreeCommands: [npm ci]\n`,
      );
      const { prompter, asked } = scripted();
      await upgradeProject(dir, '9.9.9', prompter, { assetsDir: ASSETS });
      expect(config()).toMatchObject(keys);
      expect(asked.filter(([m]) => /engineer|worktree/i.test(m))).toEqual([]);
    },
  );

  it('runs init again when the project records no version', async () => {
    seed('provider: local\nworktreesDir: wt\n');
    const { prompter, asked } = scripted();
    const out = await upgradeProject(dir, version, prompter, { assetsDir: ASSETS });
    expect(out.kind).toBe('reinit');
    expect(asked.length).toBeGreaterThan(0);
    expect(config()).toMatchObject({ kodiVersion: version, worktreesDir: 'wt' });
  });

  it('keeps an existing board on re-init and asks only the folders', async () => {
    seed('provider: azure\norganization: https://dev.azure.com/acme\nproject: P\nprTarget: main\n');
    let selects = 0;
    const { prompter, asked } = scripted();
    const counting = { ...prompter, select: async () => (selects++, 'local') };
    await upgradeProject(dir, version, counting, { assetsDir: ASSETS });
    expect(selects).toBe(0);
    expect(asked.every(([m]) => m.startsWith('Folder for'))).toBe(true);
    expect(config()).toMatchObject({
      provider: 'azure',
      organization: 'https://dev.azure.com/acme',
      prTarget: 'main',
      kodiVersion: version,
    });
  });

  it('runs init when there is no config at all', async () => {
    const out = await upgradeProject(dir, version, scripted().prompter, { assetsDir: ASSETS });
    expect(out.kind).toBe('reinit');
    expect(config().kodiVersion).toBe(version);
  });

  it('refuses to put an older harness over a newer one', async () => {
    seed('provider: local\nkodiVersion: 9.0.0\n');
    const out = await upgradeProject(dir, '2.0.0', scripted().prompter, { assetsDir: ASSETS });
    expect(out).toMatchObject({ kind: 'refused' });
    expect(config().kodiVersion).toBe('9.0.0');
  });
});

describe('the documents of an upgraded project', () => {
  let p: ReturnType<typeof specProject>;
  let old: string;
  let by: string;
  const ARCHIVED = '---\nid: ADR-0001\nstatus: deprecated\nsuperseded_by: ADR-0002\n---\n\n# Old\n';
  beforeEach(() => {
    p = specProject();
    old = p.create({ kind: 'prd', type: 'general', name: 'Opt-in', from: [p.approvedHld()] });
    p.approve(old);
    by = p.replace(old);
    p.write(old, p.read(old).replace('status: superseded', 'status: deprecated'));
    p.write(by, p.read(by).replace(/^supersedes:\n.*\n/m, ''));
    mkdirSync(join(p.dir, 'docs', 'kodi-v1', 'adr'), { recursive: true });
    writeFileSync(join(p.dir, 'docs', 'kodi-v1', 'adr', 'adr-0001-old.md'), ARCHIVED);
    record(version);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = 0;
    rmSync(p.dir, { recursive: true, force: true });
  });
  const record = (v?: string) =>
    writeFileSync(
      join(p.dir, '.claude', 'kodi-dev.yaml'),
      `provider: local\n${v ? `kodiVersion: ${v}\n` : ''}`,
    );
  const upgrade = (write?: () => void) =>
    upgradeProject(p.dir, version, scripted().prompter, {
      assetsDir: ASSETS,
      documents: { write },
    });
  const statuses = () => [old, by].map((id) => p.get(id).stored.status);

  it('are migrated last, whatever version was recorded, and the archive is left alone', async () => {
    for (const recorded of [version, '2.0.0', undefined]) {
      record(recorded);
      p.write(old, p.read(old).replace('status: superseded', 'status: deprecated'));
      const out = await upgrade();
      expect(out.kind).toBe(recorded ? 'upgraded' : 'reinit');
      expect(out.kind !== 'refused' && out.documents.changed.length).toBeGreaterThan(0);
      expect(statuses()).toEqual(['superseded', 'approved']);
    }
    expect(p.get(by).stored.supersedes).toEqual([old]);
    const again = await upgrade();
    expect(again.kind !== 'refused' && again.documents.changed).toEqual([]);
    expect(readFileSync(join(p.dir, 'docs/kodi-v1/adr/adr-0001-old.md'), 'utf-8')).toBe(ARCHIVED);
  });

  it('are not touched by an upgrade that is refused', async () => {
    record('99.0.0');
    expect((await upgrade()).kind).toBe('refused');
    expect(statuses()).toEqual(['deprecated', 'approved']);
  });

  /** The command on the temporary project, without npm. */
  async function run() {
    let stdout = '';
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      stdout += String(chunk);
      return true;
    });
    process.exitCode = 0;
    const program = new Command().exitOverride();
    registerUpgradeCommand(program, 'kodi-dev', version);
    await program.parseAsync(['node', 'kodi', 'upgrade', '--no-self-update', '-d', p.dir]);
    vi.restoreAllMocks();
    return { stdout, code: process.exitCode };
  }

  it('are reported at the end of the output', async () => {
    const { stdout, code } = await run();
    expect(code).toBe(0);
    expect(stdout).toMatch(
      /\n\nDocuments migrated \(front matter only; review them with git diff\):\n {2}.*prd-0001-.*: deprecated -> superseded \(superseded_by PRD-0002\)\n {2}.*prd-0002-.*: supersedes PRD-0001\n$/,
    );
    expect((await run()).stdout).toMatch(/\n\nDocuments: nothing to migrate\.\n$/);
  });

  it('that cannot be written fail the upgrade, which still installed the harness', async () => {
    const out = await upgrade(() => {
      throw new Error('disk full');
    });
    expect(out).toMatchObject({ kind: 'upgraded', documents: { failed: true, changed: [] } });
    expect(existsSync(join(p.dir, '.claude', 'skills', 'kodi-cli', 'SKILL.md'))).toBe(true);
  });

  // A read-only folder stops everyone but root.
  it.skipIf(process.getuid?.() === 0)(
    'make the command exit 1 when one is not written',
    async () => {
      const folder = join(p.get(old).path, '..');
      chmodSync(folder, 0o555);
      try {
        const { stdout, code } = await run();
        expect(code).toBe(1);
        expect(stdout).toContain('run kodi upgrade again');
      } finally {
        chmodSync(folder, 0o755);
      }
    },
  );
});

describe('upgrade from kodi 1.x', () => {
  const FIXTURE = fileURLToPath(new URL('./fixtures/kodi-v1/', import.meta.url));
  const files = (rel: string) =>
    existsSync(join(dir, rel))
      ? (readdirSync(join(dir, rel), { recursive: true }) as string[])
          .filter((f) => statSync(join(dir, rel, f)).isFile())
          .sort()
      : [];
  const upgrade = () => upgradeProject(dir, '2.0.0', scripted().prompter, { assetsDir: ASSETS });

  beforeEach(() => cpSync(FIXTURE, dir, { recursive: true }));

  it('moves every 1.x folder to docs/kodi-v1/<kind>, open tickets and all', async () => {
    const before = Object.fromEntries(
      ['prd', 'plan', 'adr', 'tickets', 'security', 'diagrams'].map((k) => [k, files(`docs/${k}`)]),
    );
    expect(before.tickets).toContain('status.yaml');
    const adr = readFileSync(join(dir, 'docs/adr', before.adr[0]), 'utf-8');

    const out = await upgrade();
    expect(out).toMatchObject({ kind: 'upgraded', from: '1.17.0', to: '2.0.0' });

    for (const [kind, had] of Object.entries(before)) {
      expect(had.length).toBeGreaterThan(0);
      expect(files(`docs/kodi-v1/${kind}`)).toEqual(had);
      expect(existsSync(join(dir, 'docs', kind))).toBe(false);
    }
    // nothing inside a moved file is rewritten
    expect(readFileSync(join(dir, 'docs/kodi-v1/adr', before.adr[0]), 'utf-8')).toBe(adr);
    // the design folder is not a 1.x leftover: it stays where it is
    expect(existsSync(join(dir, 'docs/artifacts/README.md'))).toBe(true);
    expect(out.kind === 'upgraded' && out.migration).toEqual(
      expect.arrayContaining([
        'docs/prd/ -> docs/kodi-v1/prd/ (2 files)',
        'docs/tickets/ -> docs/kodi-v1/tickets/ (9 files), 7 tickets still open',
      ]),
    );
  });

  it('leaves a config with only the two 2.x folders, and the layout of a 2.x project', async () => {
    await upgrade();
    expect(config()).toEqual({
      provider: 'local',
      kodiVersion: '2.0.0',
      paths: { design: 'docs/artifacts', hld: 'docs/hld' },
    });
    expect(existsSync(join(dir, 'docs/hld'))).toBe(true);
    expect(files('docs/hld')).toEqual([]);
  });

  it('restarts numbering: nothing under docs/kodi-v1 counts', async () => {
    await upgrade();
    const root = hldRoot(dir);
    for (const kind of ['hld', 'prd', 'fdd', 'adr', 'ticket'] as const) {
      expect(nextId(root, kind)).toMatch(/-0001$/);
    }
    expect(scanArtifacts(root)).toEqual([]);
  });

  it('removes what kodi add left, and names the skills it does not ship', async () => {
    const out = await upgrade();
    expect(existsSync(join(dir, '.claude/kodi/packs.yaml'))).toBe(false);
    expect(existsSync(join(dir, '.claude/kodi'))).toBe(false);
    expect(readFileSync(join(dir, 'CLAUDE.md'), 'utf-8')).toBe(
      '# Project\n\nStack: FastAPI and React.\n\n## Rules\n\nKeep it small.\n',
    );
    expect(existsSync(join(dir, '.claude/skills/fastapi-crud/SKILL.md'))).toBe(true);
    const lines = out.kind === 'upgraded' ? (out.migration ?? []) : [];
    expect(lines).toContain(
      '.claude/kodi/packs.yaml (removed: kodi no longer installs skill packs)',
    );
    expect(lines).toContain('CLAUDE.md (skill pack blocks removed)');
    expect(lines.find((l) => l.startsWith('skills kodi does not ship'))).toContain('fastapi-crud');
  });

  it('merges into a docs/kodi-v1 that already exists, keeping both files of one name', async () => {
    const name = files('docs/adr')[0];
    mkdirSync(join(dir, 'docs/kodi-v1/adr'), { recursive: true });
    writeFileSync(join(dir, 'docs/kodi-v1/adr', name), 'already archived\n');
    writeFileSync(join(dir, 'docs/kodi-v1/adr', 'older.md'), 'older\n');
    await upgrade();
    const archived = files('docs/kodi-v1/adr');
    expect(archived).toContain('older.md');
    expect(readFileSync(join(dir, 'docs/kodi-v1/adr', name), 'utf-8')).toBe('already archived\n');
    expect(archived).toContain(name.replace(/\.md$/, '-2.md'));
    expect(archived).toHaveLength(5);
  });

  it('follows the folders the 1.x config named, and skips one that is not there', async () => {
    renameSync(join(dir, 'docs/prd'), join(dir, 'specs'));
    writeFileSync(
      join(dir, '.claude/kodi-dev.yaml'),
      'provider: local\nkodiVersion: 1.17.0\npaths:\n  prd: specs\n  autopilot: docs/autopilot\n',
    );
    const out = await upgrade();
    expect(files('docs/kodi-v1/prd')).toHaveLength(2);
    expect(existsSync(join(dir, 'specs'))).toBe(false);
    const lines = out.kind === 'upgraded' ? (out.migration ?? []) : [];
    expect(lines).toContain('specs/ -> docs/kodi-v1/prd/ (2 files)');
    expect(lines.some((l) => l.includes('autopilot'))).toBe(false);
  });

  it('moves a 1.x project that never recorded its version, then runs init', async () => {
    writeFileSync(join(dir, '.claude/kodi-dev.yaml'), 'provider: local\nprefix: KODI\n');
    const out = await upgrade();
    expect(out.kind).toBe('reinit');
    expect(files('docs/kodi-v1/tickets')).toHaveLength(9);
    expect(config()).toEqual({
      provider: 'local',
      kodiVersion: '2.0.0',
      paths: { design: 'docs/artifacts', hld: 'docs/hld' },
    });
  });

  it('does nothing of the kind on a second run', async () => {
    await upgrade();
    const again = await upgrade();
    expect(again.kind === 'upgraded' && again.migration).toBeUndefined();
    expect(files('docs/kodi-v1/tickets')).toHaveLength(9);
  });

  it('installs the 2.x harness: the new agent in, the retired skills out', async () => {
    for (const skill of ['kodi-followup', 'kodi-autopilot', 'kodi-security', 'kodi-refactor']) {
      mkdirSync(join(dir, '.claude/skills', skill), { recursive: true });
      writeFileSync(join(dir, '.claude/skills', skill, 'SKILL.md'), 'from kodi 1.x\n');
    }
    const out = await upgrade();
    for (const skill of ['kodi-followup', 'kodi-autopilot', 'kodi-security', 'kodi-refactor']) {
      expect(existsSync(join(dir, '.claude/skills', skill))).toBe(false);
    }
    expect(existsSync(join(dir, '.claude/agents/plan-investigator.md'))).toBe(true);
    expect(existsSync(join(dir, '.claude/skills/kodi-cli/references/lifecycle.md'))).toBe(true);
    // a retired kodi skill is not one "kodi does not ship" for the human to judge
    const lines = out.kind === 'upgraded' ? (out.migration ?? []) : [];
    expect(lines.find((l) => l.startsWith('skills kodi does not ship'))).not.toContain(
      'kodi-followup',
    );
  });

  it('ends by strongly recommending /kodi-discover', async () => {
    const out = await upgrade();
    const text = renderMigration(out.kind === 'upgraded' ? (out.migration ?? []) : []);
    expect(text).toContain('docs/tickets/ -> docs/kodi-v1/tickets/');
    expect(text).toContain('numbering restarts at 0001');
    expect(text).toContain('Run /kodi-discover next. It is strongly recommended');
  });

  it('tells a 1.x project from a 2.x one', () => {
    expect(isV1Project(dir, { provider: 'local', kodiVersion: '1.17.0' })).toBe(true);
    expect(isV1Project(dir, { provider: 'local', kodiVersion: '2.0.0' })).toBe(false);
    expect(isV1Project(dir, { provider: 'local' })).toBe(true);
    rmSync(join(dir, 'docs'), { recursive: true });
    expect(isV1Project(dir, { provider: 'local' })).toBe(false);
    expect(isV1Project(dir, { provider: 'local', paths: { adr: 'arch' } })).toBe(true);
    expect(isV1Project(dir, undefined)).toBe(false);
  });
});

describe('the session sees the folders and the version', () => {
  it('injects the configured folders', () => {
    const text = orchestratorBootstrap(artifactPaths({ paths: { hld: 'specs/hld' } }));
    expect(text).toContain('`hld` → `specs/hld/`');
    expect(text).not.toContain('## Version');
  });

  it('warns that an upgrade across a major version moves the old artifacts', () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\nkodiVersion: 1.17.0\n');
    const text = sessionContext(dir, '2.0.0');
    expect(text).toContain('kodi 1.17.0; kodi 2.0.0 is installed');
    expect(text).toContain('This is a major upgrade');
    expect(text).toContain('Strongly recommend `/kodi-discover`');
    expect(sessionContext(dir, '1.18.0')).not.toContain('major upgrade');
  });

  it('states the laws and the commands of kodi 2, and none of what left', () => {
    const text = orchestratorBootstrap();
    expect(text).toContain('Everything starts from an HLD');
    expect(text).toContain('The full gate is never run');
    expect(text).toContain('`hld` → `docs/hld/`');
    for (const gone of ['kodi-followup', 'kodi-autopilot', 'kodi-security', 'kodi-refactor']) {
      expect(text).not.toContain(gone);
    }
  });

  it('says when the harness is behind the installed kodi', () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\nkodiVersion: 1.6.1\n');
    expect(sessionContext(dir, '1.8.0')).toContain('kodi 1.6.1; kodi 1.8.0 is installed');
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\nkodiVersion: 1.8.0\n');
    expect(sessionContext(dir, '1.8.0')).not.toContain('## Version');
  });
});
