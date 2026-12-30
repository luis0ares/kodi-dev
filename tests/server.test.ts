import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import {
  createKodiServer,
  launchdPlist,
  listenerPid,
  stopLegacyGalleries,
  probeServer,
  readRegistry,
  registerProject,
  resolveInside,
  serverPort,
  slugFor,
  systemdUnit,
} from '../src/server.js';

// Every temporary folder a test makes, removed after it.
const temps: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

/** A project with a kodi config and a design folder holding three kinds of artifact. */
function project(name = 'my-app'): string {
  const root = join(tempDir('kodi-server-'), name);
  mkdirSync(join(root, '.claude'), { recursive: true });
  writeFileSync(join(root, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
  const design = join(root, 'docs', 'artifacts');
  const put = (rel: string, body: string) => {
    mkdirSync(join(design, rel, '..'), { recursive: true });
    writeFileSync(join(design, rel), body);
  };
  put(
    'README.md',
    [
      '| directory | artifact | version | status |',
      '|---|---|---|---|',
      '| `page/` | `index.html` | — | Approved 2026-12-02 by Ana |',
      '| `deep/` | `canvas/Main.html` | — | Draft 2026-12-01 |',
      '| `remote/` | https://example.com/canvas | — | Draft 2026-12-03 |',
      '| `board/` | https://claude.ai/artifact/abc, snapshot `canvas/` | `v7` | Draft 2026-12-04 |',
    ].join('\n'),
  );
  put('page/index.html', '<link rel="stylesheet" href="style.css"><h1>page</h1>');
  put('page/style.css', 'h1{}');
  put('deep/canvas/Main.html', '<h1>deep</h1>');
  put('remote/notes.md', '# n');
  put('bare/notes.md', '# n');
  put(
    'board/canvas/canvas.json',
    JSON.stringify({
      v: 3,
      title: 'Board',
      boards: { 'Main.dc.html': { x: 0, y: 0, w: 400, h: 300 } },
      order: ['Main.dc.html'],
      notes: {},
    }),
  );
  put(
    'board/canvas/Main.dc.html',
    '<!doctype html><html><head><script src="./support.js"></script></head><body><x-dc>' +
      '<img src="/_blob/abc12"><dc-import name="Card"></dc-import></x-dc></body></html>',
  );
  put('board/canvas/Card.dc.html', '<x-dc><dc-import name="Chip"></dc-import></x-dc>');
  put('board/canvas/Chip.dc.html', '<x-dc>chip</x-dc>');
  put('board/canvas/_blob/abc12.png', 'png');
  return root;
}

let home: string;
beforeEach(() => {
  home = tempDir('kodi-home-');
  process.env.KODI_HOME = home;
});
afterEach(() => {
  delete process.env.KODI_HOME;
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('the project registry', () => {
  it('gives a project its folder name, the same every time', () => {
    const root = project('My App');
    expect(slugFor(root)).toBe('my-app');
    expect(registerProject(root)).toBe('my-app');
    expect(registerProject(root)).toBe('my-app');
    expect(readRegistry()).toEqual({ 'my-app': root });
  });

  it('tells two projects with the same folder name apart', () => {
    const a = registerProject(project('api'));
    const b = registerProject(project('api'));
    expect(a).toBe('api');
    expect(b).toMatch(/^api-[0-9a-f]{4}$/);
  });
});

describe('resolveInside', () => {
  it('finds files inside the folder and nothing outside it', () => {
    const dir = join(project(), 'docs', 'artifacts');
    const outside = tempDir('kodi-outside-');
    writeFileSync(join(outside, 'secret'), 's');
    symlinkSync(outside, join(dir, 'leak'));
    expect(resolveInside(dir, '/page/index.html')).toBe(join(dir, 'page', 'index.html'));
    expect(resolveInside(dir, '/../../.claude/kodi-dev.yaml')).toBeUndefined();
    expect(resolveInside(dir, '/%2e%2e/%2e%2e/.claude/kodi-dev.yaml')).toBeUndefined();
    expect(resolveInside(dir, '/leak/secret')).toBeUndefined();
    expect(resolveInside(dir, '/%E0%A4%A')).toBeUndefined();
  });
});

describe('the kodi server', () => {
  let server: http.Server | undefined;
  afterEach(() => {
    server?.close();
    server = undefined;
  });

  async function start() {
    const slug = registerProject(project());
    server = createKodiServer('9.9.9');
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    const get = (path: string, host = `127.0.0.1:${port}`) =>
      new Promise<{ status: number; location?: string; type?: string; body: string }>((done) =>
        http.get({ host: '127.0.0.1', port, path, headers: { host } }, (res) => {
          let body = '';
          res.setEncoding('utf-8');
          res.on('data', (c) => (body += c));
          res.on('end', () =>
            done({
              status: res.statusCode ?? 0,
              location: res.headers.location,
              type: res.headers['content-type'],
              body,
            }),
          );
        }),
      );
    return { slug, port, get };
  }

  it('answers its health probe with its version and pid', async () => {
    const { port } = await start();
    expect(await probeServer(port)).toEqual({
      app: 'kodi-server',
      version: '9.9.9',
      pid: process.pid,
    });
  });

  it('lists every project at /', async () => {
    const { get } = await start();
    const r = await get('/');
    expect(r.body).toContain('href="/my-app/artifacts"');
    expect(r.body).toContain('Artifacts <span>5</span>');
    expect(r.body).toContain('href="/my-app/tickets">Tickets <span>0</span>');
    expect(r.body).toContain('href="/my-app/documents">Documents <span>0</span>');
  });

  it('serves the shell every page shares, and every project with what it holds', async () => {
    const { get } = await start();
    const css = await get('/__kodi/shell.css');
    expect(css.type).toBe('text/css; charset=utf-8');
    expect(css.body).toContain(":root[data-theme='dark']");
    expect(css.body).toContain('.kd-side');
    const js = await get('/__kodi/shell.js');
    expect(js.type).toContain('javascript');
    expect(js.body).toContain('kodi-theme');
    expect(js.body).toContain('data-kd-collapse');
    const json = JSON.parse((await get('/__kodi/projects.json')).body);
    expect(json.projects).toEqual([
      { slug: 'my-app', root: expect.any(String), artifacts: 5, tickets: 0, documents: 0 },
    ]);
    expect(json.address).toMatch(/^127\.0\.0\.1:\d+$/);
  });

  it('draws each page in the shell: the sidebar of its project, the current page marked', async () => {
    const { get } = await start();
    const home = (await get('/')).body;
    expect(home).toContain(
      '<link rel="stylesheet" href="/__kodi/shell.css"><script src="/__kodi/shell.js"></script>',
    );
    expect(home).toContain('class="kd-side"');
    expect(home).toContain('Choose a project');
    expect(home).not.toContain('aria-label="Project pages"');
    const gallery = (await get('/my-app/artifacts')).body;
    expect(gallery).toContain('<a href="/my-app/artifacts" title="Artifacts" aria-current="page">');
    expect(gallery).toContain('<a href="/my-app/tickets" title="Tickets">');
    expect(gallery).toContain(
      '<span class="kd-label">Artifacts</span><span class="kd-count">5</span>',
    );
    expect(gallery).toContain('data-kd-theme');
    expect(gallery).toContain('data-kd-collapse');
    const viewer = (await get('/my-app/artifacts/board/')).body;
    expect(viewer).toContain('class="kd-side"');
    expect(viewer).toContain('<span class="kd-here kd-mono">board</span>');
    // A miniature in the gallery is the canvas alone, without the shell around it.
    expect((await get('/my-app/artifacts/board/?embed=1')).body).not.toContain('kd-side');
  });

  it('serves the gallery at /<project>/artifacts', async () => {
    const { get } = await start();
    for (const path of ['/my-app/artifacts', '/my-app/artifacts/']) {
      const r = await get(path);
      expect(r.status).toBe(200);
      expect(r.body).toContain('my-app · Artifacts');
      expect(r.body).toContain('<iframe src="/my-app/artifacts/page/"');
    }
    expect((await get('/nobody/artifacts')).status).toBe(404);
  });

  it('opens one artifact at /<project>/artifacts/<slug>/, its files beside it', async () => {
    const { get } = await start();
    expect(await get('/my-app/artifacts/page')).toMatchObject({
      status: 301,
      location: '/my-app/artifacts/page/',
    });
    const page = await get('/my-app/artifacts/page/');
    expect(page).toMatchObject({ status: 200, body: expect.stringContaining('<h1>page</h1>') });
    expect(await get('/my-app/artifacts/page/style.css')).toMatchObject({
      status: 200,
      type: 'text/css; charset=utf-8',
    });
    expect(await get('/my-app/artifacts/deep/')).toMatchObject({
      status: 302,
      location: '/my-app/artifacts/deep/canvas/Main.html',
    });
    expect(await get('/my-app/artifacts/remote/')).toMatchObject({
      status: 302,
      location: 'https://example.com/canvas',
    });
    expect((await get('/my-app/artifacts/bare/')).body).toContain('notes.md');
    expect((await get('/my-app/artifacts/nope/')).status).toBe(404);
    expect((await get('/my-app/artifacts/page/%2e%2e/%2e%2e/README.md')).status).toBe(404);
  });

  it('shows a saved canvas as a canvas, with a link to the original', async () => {
    const { get } = await start();
    const viewer = await get('/my-app/artifacts/board/');
    expect(viewer.status).toBe(200);
    expect(viewer.body).toContain('id="kodi-canvas"');
    expect(viewer.body).toContain('"base":"/my-app/artifacts/board/canvas/"');
    expect(viewer.body).toContain('href="https://claude.ai/artifact/abc"');
    expect(viewer.body).toContain('id="page-select"');
    const embed = await get('/my-app/artifacts/board/?embed=1');
    expect(embed.body).toContain('<body class="embed">');
    expect(embed.body).not.toContain('Open original');
    // A drag on the canvas pans: it never selects the text of a note or a frame's name.
    expect(viewer.body).toMatch(/#viewport\{[^}]*user-select:none/);
    const script = (await get('/__kodi/canvas/viewer.js')).body;
    expect(script).toContain('kodi-canvas');
    expect(script).toMatch(/e\.button === 0 &&[^\n]*\n\s*e\.preventDefault\(\)/);
    expect((await get('/my-app/artifacts')).body).toContain('/my-app/artifacts/board/?embed=1');
  });

  it("serves an artboard with kodi's runtime, its imports inlined, its uploads relinked", async () => {
    const { get } = await start();
    expect((await get('/my-app/artifacts/board/canvas/support.js')).body).toContain('DCLogic');
    const main = await get('/my-app/artifacts/board/canvas/Main.dc.html');
    expect(main.body).toContain('id="kodi-dc-sources"');
    expect(main.body).toContain('"Card":');
    expect(main.body).toContain('"Chip":');
    expect(main.body).toContain('<img src="./_blob/abc12">');
    expect(await get('/my-app/artifacts/board/canvas/_blob/abc12')).toMatchObject({
      status: 200,
      type: 'image/png',
    });
  });

  it('refuses a Host that is not the loopback address', async () => {
    const { get } = await start();
    expect((await get('/', 'evil.example')).status).toBe(421);
  });
});

describe('the boot service', () => {
  const spec = { node: '/usr/bin/node', cli: '/opt/kodi/dist/index.js', home: '/home/a 100%' };

  it('runs the server in the foreground from the home folder (systemd)', () => {
    const unit = systemdUnit(spec);
    expect(unit).toContain('WorkingDirectory=/home/a 100%%');
    expect(unit).toContain(
      'ExecStart="/usr/bin/node" "/opt/kodi/dist/index.js" "server" "--foreground"',
    );
    expect(unit).toContain('Restart=on-failure');
    expect(unit).toContain('WantedBy=default.target');
  });

  it('starts at login and restarts only after a failure (launchd)', () => {
    const plist = launchdPlist(spec);
    expect(plist).toContain('<string>--foreground</string>');
    expect(plist).toContain('<key>RunAtLoad</key>\n  <true/>');
    expect(plist).toContain('<key>SuccessfulExit</key>\n    <false/>');
  });

  it('uses port 41000 unless KODI_SERVER_PORT says otherwise', () => {
    expect(serverPort()).toBe(41_000);
    process.env.KODI_SERVER_PORT = '4123';
    expect(serverPort()).toBe(4123);
    delete process.env.KODI_SERVER_PORT;
  });
});

describe.runIf(process.platform === 'linux')('1.13.0 galleries left running', () => {
  it('finds the pid listening on a port', async () => {
    const server = http.createServer();
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as AddressInfo).port;
    expect(listenerPid(port)).toBe(process.pid);
    server.close();
  });

  it('stops a per-project gallery on its old port, and nothing else', async () => {
    // A stand-in for a 1.13.0 gallery: a separate process answering its health probe.
    const script = `
      const http = require('node:http');
      const s = http.createServer((q, r) => r.end(JSON.stringify({ app: 'kodi-artifacts', dir: '/old' })));
      const tryPort = (p) => s.once('error', () => tryPort(p + 1)).listen(p, '127.0.0.1', () => console.log(p));
      tryPort(41900);`;
    const child = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'ignore'] });
    const port = await new Promise<number>((r) =>
      child.stdout.once('data', (d) => r(Number(String(d)))),
    );
    const exited = new Promise((r) => child.once('exit', r));

    const other = http.createServer((_q, r) => r.end('{}'));
    await new Promise<void>((r) => other.listen(port + 1, '127.0.0.1', r));

    expect(await stopLegacyGalleries([port, port + 1])).toEqual([`/old (port ${port})`]);
    await exited;
    expect(other.listening).toBe(true);
    other.close();
  });
});
