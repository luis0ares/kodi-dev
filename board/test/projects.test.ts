// The board of every kodi project (`/<project>/tickets`): which tickets folder a
// project reads, one watch per folder, and the per-project live route.

import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GET } from '@/app/[project]/tickets/events/route';
import { projectRoot, ticketsDirFor } from '@/lib/projects';
import { DEBOUNCE_MS, dispose, subscribe } from '@/lib/watch/status-watch';

const ORIGINAL_HOME = process.env.KODI_HOME;
let home: string;

/** A registered kodi project; `tickets` is its `paths.tickets`, when it sets one. */
function project(slug: string, tickets?: string): string {
  const root = mkdtempSync(join(tmpdir(), `kodi-board-${slug}-`));
  if (tickets) {
    mkdirSync(join(root, '.claude'), { recursive: true });
    writeFileSync(join(root, '.claude', 'kodi-dev.yaml'), `provider: local\npaths:\n  tickets: ${tickets}\n`);
  }
  const file = join(home, 'projects.json');
  let list: { projects: Record<string, string> } = { projects: {} };
  try {
    list = JSON.parse(readFileSync(file, 'utf-8'));
  } catch {
    /* first project */
  }
  list.projects[slug] = root;
  writeFileSync(file, JSON.stringify(list));
  return root;
}

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'kodi-home-'));
  process.env.KODI_HOME = home;
});
afterEach(() => {
  dispose();
  if (ORIGINAL_HOME === undefined) delete process.env.KODI_HOME;
  else process.env.KODI_HOME = ORIGINAL_HOME;
});

describe('ticketsDirFor', () => {
  it("reads the project's paths.tickets, or docs/tickets", () => {
    const a = project('api', './work/tickets/');
    const b = project('web');
    expect(ticketsDirFor('api')).toBe(join(a, 'work', 'tickets'));
    expect(ticketsDirFor('web')).toBe(join(b, 'docs', 'tickets'));
  });

  it('knows only registered projects, by a slug-shaped key', () => {
    project('api');
    expect(ticketsDirFor('nope')).toBeNull();
    expect(projectRoot('../api')).toBeNull();
    expect(projectRoot('__proto__')).toBeNull();
    expect(projectRoot('constructor')).toBeNull();
  });
});

describe('one watch per tickets folder', () => {
  function delay(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  it("pokes only the subscribers of the folder that changed", async () => {
    const a = mkdtempSync(join(tmpdir(), 'kodi-a-'));
    const b = mkdtempSync(join(tmpdir(), 'kodi-b-'));
    let pokedA = 0;
    let pokedB = 0;
    subscribe(() => pokedA++, a);
    subscribe(() => pokedB++, b);
    await delay(50);
    writeFileSync(join(a, 'status.yaml.tmp'), 'x');
    renameSync(join(a, 'status.yaml.tmp'), join(a, 'status.yaml'));
    await delay(DEBOUNCE_MS + 400);
    expect(pokedA).toBeGreaterThan(0);
    expect(pokedB).toBe(0);
  });
});

describe('/<project>/tickets/events', () => {
  const req = () =>
    new Request('http://127.0.0.1:41000/api/tickets/events', {
      headers: { host: '127.0.0.1:41000' },
    });

  it('streams for a registered project, and is 404 for any other', async () => {
    const root = project('api');
    mkdirSync(join(root, 'docs', 'tickets'), { recursive: true });
    const ok = await GET(req(), { params: Promise.resolve({ project: 'api' }) });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toContain('text/event-stream');
    await ok.body?.cancel();
    const missing = await GET(req(), { params: Promise.resolve({ project: 'nope' }) });
    expect(missing.status).toBe(404);
  });
});
