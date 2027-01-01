import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { engineersOf, loadBoardConfig, worktreeSettings } from '../src/config.js';
import { resolveProvider } from '../src/providers/index.js';

describe('loadBoardConfig', () => {
  let dir: string;
  const write = (yaml: string) => writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), yaml);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kodi-config-'));
    mkdirSync(join(dir, '.claude'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('refuses a github project instead of quietly writing local tickets', () => {
    write('provider: github\nrepository: acme/app\n');
    expect(() => loadBoardConfig(dir)).toThrow(/provider "github" is not supported/);
    expect(() => resolveProvider(dir)).toThrow(/Run `kodi init`/);
  });

  it('reads azure and local', () => {
    write('provider: azure\nproject: Beta\n');
    expect(loadBoardConfig(dir)).toMatchObject({ provider: 'azure', project: 'Beta' });
    write('provider: local\nprefix: ACME\n');
    expect(loadBoardConfig(dir)).toMatchObject({ provider: 'local', prefix: 'ACME' });
  });

  it('falls back to local when unconfigured or unreadable', () => {
    expect(loadBoardConfig(dir).provider).toBe('local');
    write('{ not: valid: yaml');
    expect(loadBoardConfig(dir).provider).toBe('local');
  });

  it('gives each worktree key its own default', () => {
    write('provider: local\n');
    expect(engineersOf(loadBoardConfig(dir))).toBe(3);
    expect(worktreeSettings(loadBoardConfig(dir))).toEqual({
      links: ['.env'],
      linksListed: false,
      commands: [],
    });
    write('engineers: 1\nworktreeCommands: [npm ci, make db]\n');
    expect(engineersOf(loadBoardConfig(dir))).toBe(1);
    expect(worktreeSettings(loadBoardConfig(dir))).toEqual({
      links: ['.env'],
      linksListed: false,
      commands: ['npm ci', 'make db'],
    });
    write('worktreeLinks: []\n');
    expect(worktreeSettings(loadBoardConfig(dir))).toMatchObject({ links: [], linksListed: true });
    write('worktreeLinks: [./.env, config/local/, a/../b]\n');
    expect(worktreeSettings(loadBoardConfig(dir)).links).toEqual([
      '.env',
      join('config', 'local'),
      'b',
    ]);
  });

  it.each(['0', '-1', '1.5', '"2"', 'many', ''])('refuses engineers: %s', (value) => {
    write(`engineers: ${value}\n`);
    expect(() => engineersOf(loadBoardConfig(dir))).toThrow(
      'kodi-dev.yaml: engineers must be a whole number, 1 or more',
    );
  });

  it.each(['../x', '/etc/passwd', 'a/../../x', '.', '..'])('refuses a link to %s', (path) => {
    write(`worktreeLinks: ["${path}"]\n`);
    expect(() => worktreeSettings(loadBoardConfig(dir))).toThrow(
      `kodi-dev.yaml: worktreeLinks: ${path} is outside the project`,
    );
  });

  it('refuses a list that is not one, or holds something empty', () => {
    for (const value of ['.env', '[""]', '[1]', '']) {
      write(`worktreeLinks: ${value}\n`);
      expect(() => worktreeSettings(loadBoardConfig(dir))).toThrow(
        'kodi-dev.yaml: worktreeLinks must be a list of paths',
      );
      write(`worktreeCommands: ${value === '.env' ? 'npm ci' : value}\n`);
      expect(() => worktreeSettings(loadBoardConfig(dir))).toThrow(
        'kodi-dev.yaml: worktreeCommands must be a list of commands, none empty',
      );
    }
  });
});
