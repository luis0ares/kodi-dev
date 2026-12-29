// The live-watch route of a project, `/<project>/tickets/events`: method gating
// (405), loopback and same-origin gating (403), the stream headers with no permissive
// CORS, the bare `change` event (no ticket data crosses the wire), and teardown.

import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DELETE,
  GET,
  HEAD,
  OPTIONS,
  PATCH,
  POST,
  PUT,
} from '@/app/[project]/tickets/events/route';
import { dispose } from '@/lib/watch/tree-watch';
import { makeHome, registerProject } from './helpers';

const ORIGINAL_HOME = process.env.KODI_HOME;
const decoder = new TextDecoder();
const controllers: AbortController[] = [];
let home: string;
let hld: string;

beforeEach(() => {
  home = makeHome();
  hld = join(registerProject(home, 'api'), 'docs', 'hld');
  mkdirSync(join(hld, '0001-billing', 'tickets'), { recursive: true });
});
afterEach(() => {
  for (const ac of controllers.splice(0)) ac.abort();
  dispose();
  if (ORIGINAL_HOME === undefined) delete process.env.KODI_HOME;
  else process.env.KODI_HOME = ORIGINAL_HOME;
});

const params = (project = 'api') => ({ params: Promise.resolve({ project }) });

function request(headers: Record<string, string> = { host: '127.0.0.1:41000' }): Request {
  const ac = new AbortController();
  controllers.push(ac);
  return new Request('http://127.0.0.1:41000/api/tickets/events', { headers, signal: ac.signal });
}

/** Read the stream until `needle` shows up or the time runs out. */
async function readUntil(res: Response, needle: string, timeoutMs = 3000): Promise<string> {
  const reader = res.body!.getReader();
  const deadline = Date.now() + timeoutMs;
  let text = '';
  while (Date.now() < deadline && !text.includes(needle)) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise<undefined>((r) => setTimeout(() => r(undefined), deadline - Date.now())),
    ]);
    if (!chunk || chunk.done) break;
    text += decoder.decode(chunk.value);
  }
  await reader.cancel();
  return text;
}

describe('GET', () => {
  it('opens an event stream for a registered project, without permissive CORS', async () => {
    const res = await GET(request(), params());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toContain('no-cache');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(await readUntil(res, ': connected')).toContain(': connected');
  });

  it('is 404 for a project kodi does not know', async () => {
    expect((await GET(request(), params('nope'))).status).toBe(404);
    expect((await GET(request(), params('../api'))).status).toBe(404);
  });

  it.each([
    [{ host: 'evil.example' }],
    [{ host: '127.0.0.1:41000', origin: 'http://evil.example' }],
    [{}],
  ])('refuses a request that is not loopback and same-origin: %j', async (headers) => {
    expect((await GET(request(headers), params())).status).toBe(403);
  });

  it('sends a bare change tick when a ticket file is written, and no ticket data', async () => {
    const res = await GET(request(), params());
    const file = join(hld, '0001-billing', 'tickets', 'task-0001-secret-name.md');
    setTimeout(() => {
      writeFileSync(`${file}.tmp`, '---\nname: Secret name\n---\n');
      renameSync(`${file}.tmp`, file);
    }, 100);
    const text = await readUntil(res, 'event: change');
    expect(text).toContain('event: change\ndata: ');
    expect(text).not.toContain('Secret');
    expect(text).not.toContain('task-0001');
  });
});

describe('every other method', () => {
  it('is 405 and names GET', async () => {
    for (const handler of [POST, PUT, PATCH, DELETE, HEAD, OPTIONS]) {
      const res = await handler();
      expect(res.status).toBe(405);
      expect(res.headers.get('allow')).toBe('GET');
    }
  });
});
