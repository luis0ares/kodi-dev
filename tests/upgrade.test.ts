import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { orchestratorBootstrap } from '../src/bootstrap.js';
import { sessionContext } from '../src/commands/hook.js';
import {
  askArtifactPaths,
  parsePathFlags,
  PERMISSION_DENY,
  runInit,
} from '../src/commands/init.js';
import { upgradeProject } from '../src/commands/upgrade.js';
import {
  artifactPaths,
  DEFAULT_ARTIFACT_PATHS,
  LEGACY_ARTIFACT_PATHS,
  legacyArtifactPaths,
  localPaths,
} from '../src/config.js';
import { guardAdr } from '../src/hooks.js';
import type { Prompter } from '../src/prompt.js';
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
    mkdirSync(join(dir, '.claude'));
    writeFileSync(
      join(dir, '.claude', 'kodi-dev.yaml'),
      'provider: local\npaths:\n  tickets: work/tickets\n',
    );
    expect(localPaths(dir).root).toBe(join(dir, 'work', 'tickets'));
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

  it('keeps what it does not ask about: an old prefix, worktreesDir, sourceBranch', async () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(
      join(dir, '.claude', 'kodi-dev.yaml'),
      'provider: local\nprefix: KODI\nworktreesDir: wt\nsourceBranch: develop\npaths:\n  hld: h\n',
    );
    const { prompter, asked } = scripted();
    await runInit(dir, prompter, { provider: 'local', assetsDir: ASSETS });
    expect(config()).toMatchObject({ prefix: 'KODI', worktreesDir: 'wt', sourceBranch: 'develop' });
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
    seed('provider: local\nkodiVersion: 1.6.1\npaths:\n  prd: specs/prd\n');
    writeFileSync(join(dir, '.claude', 'agents', 'build-orchestrator.md'), 'old\n');
    const { prompter, asked } = scripted();
    const out = await upgradeProject(dir, '9.9.9', prompter, { assetsDir: ASSETS });
    expect(out).toMatchObject({ kind: 'upgraded', from: '1.6.1', to: '9.9.9' });
    expect(asked).toEqual([]);
    expect(config()).toMatchObject({ kodiVersion: '9.9.9', paths: { prd: 'specs/prd' } });
    // every folder kind is written out, the ones the project lacked at their default
    expect(config().paths).toEqual({ ...DEFAULT_ARTIFACT_PATHS, prd: 'specs/prd' });
    expect(out.kind === 'upgraded' && out.lines).toEqual(
      expect.arrayContaining([
        'paths.design: docs/artifacts (new folder, default)',
        'paths.hld: docs/hld (new folder, default)',
      ]),
    );
    expect(existsSync(join(dir, '.claude', 'agents', 'engineer.md'))).toBe(true);
    expect(existsSync(join(dir, '.claude', 'agents', 'build-orchestrator.md'))).toBe(false);
    expect(existsSync(join(dir, '.claude', 'settings.json'))).toBe(true);
  });

  it('runs init again when the project records no version', async () => {
    seed('provider: local\nprefix: KODI\n');
    const { prompter, asked } = scripted();
    const out = await upgradeProject(dir, version, prompter, { assetsDir: ASSETS });
    expect(out.kind).toBe('reinit');
    expect(asked.length).toBeGreaterThan(0);
    expect(config()).toMatchObject({ kodiVersion: version, prefix: 'KODI' });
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
    const out = await upgradeProject(dir, '1.7.0', scripted().prompter, { assetsDir: ASSETS });
    expect(out).toMatchObject({ kind: 'refused' });
    expect(config().kodiVersion).toBe('9.0.0');
  });
});

describe('the session sees the folders and the version', () => {
  it('injects the configured folders', () => {
    const text = orchestratorBootstrap(artifactPaths({ paths: { hld: 'specs/hld' } }));
    expect(text).toContain('`hld` → `specs/hld/`');
    expect(text).not.toContain('## Version');
  });

  it('says when the harness is behind the installed kodi', () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\nkodiVersion: 1.6.1\n');
    expect(sessionContext(dir, '1.8.0')).toContain('kodi 1.6.1; kodi 1.8.0 is installed');
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\nkodiVersion: 1.8.0\n');
    expect(sessionContext(dir, '1.8.0')).not.toContain('## Version');
  });
});

describe('guard-adr follows the configured folder', () => {
  it('guards the adr folder the config names, and not docs/adr', () => {
    mkdirSync(join(dir, '.claude'));
    writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\npaths:\n  adr: arch\n');
    for (const d of ['arch', 'docs/adr']) {
      mkdirSync(join(dir, d), { recursive: true });
      writeFileSync(join(dir, d, '0001.md'), '**Status:** Accepted\n');
    }
    const edit = (p: string) => ({ cwd: dir, tool_input: { file_path: join(dir, p) } });
    expect(guardAdr(edit('arch/0001.md'), { read: () => dir }).code).toBe(2);
    expect(guardAdr(edit('docs/adr/0001.md'), { read: () => dir }).code).toBe(0);
  });
});
