// Which folder a project's board pages read, and which kodi server the board asks.

import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hldDirFor, projectRoot, serverUrl } from '@/lib/projects';
import { makeHome, registerProject } from './helpers';

const ORIGINAL_HOME = process.env.KODI_HOME;
const ORIGINAL_URL = process.env.KODI_SERVER_URL;
let home: string;

beforeEach(() => {
  home = makeHome();
});
afterEach(() => {
  if (ORIGINAL_HOME === undefined) delete process.env.KODI_HOME;
  else process.env.KODI_HOME = ORIGINAL_HOME;
  if (ORIGINAL_URL === undefined) delete process.env.KODI_SERVER_URL;
  else process.env.KODI_SERVER_URL = ORIGINAL_URL;
});

describe('hldDirFor', () => {
  it("reads the project's paths.hld, or docs/hld", () => {
    const a = registerProject(home, 'api', './specs/hld/');
    const b = registerProject(home, 'web');
    expect(hldDirFor('api')).toBe(join(a, 'specs', 'hld'));
    expect(hldDirFor('web')).toBe(join(b, 'docs', 'hld'));
  });

  it('knows only registered projects, by a slug-shaped key', () => {
    registerProject(home, 'api');
    expect(hldDirFor('nope')).toBeNull();
    expect(projectRoot('../api')).toBeNull();
    expect(projectRoot('__proto__')).toBeNull();
    expect(projectRoot('constructor')).toBeNull();
  });
});

describe('serverUrl', () => {
  it('is the loopback address the kodi server passed', () => {
    process.env.KODI_SERVER_URL = 'http://127.0.0.1:41000';
    expect(serverUrl()).toBe('http://127.0.0.1:41000');
  });

  it.each([undefined, '', 'http://example.com:41000', 'https://127.0.0.1:41000', 'http://127.0.0.1'])(
    'refuses %s',
    (value) => {
      if (value === undefined) delete process.env.KODI_SERVER_URL;
      else process.env.KODI_SERVER_URL = value;
      expect(serverUrl()).toBeNull();
    },
  );
});
