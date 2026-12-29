import { spawn } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  artifactPath,
  listArtifacts,
  renderCanvasViewer,
  renderGallery,
  renderProjects,
} from './artifacts.js';
import { artifactPaths, loadBoardConfig, stateFilePath } from './config.js';
import { Board, boardProject, isBoardPath } from './board.js';
import { artifactModel, boardModel, documentsModel } from './board-data.js';
import { execRead } from './exec.js';
import { projectsSummary } from './shell.js';
import { isNewerVersion } from './update-check.js';

/**
 * The kodi server: one loopback HTTP server for every project on this machine.
 *
 *   /                                   every registered project
 *   /<project>/artifacts                that project's gallery
 *   /<project>/artifacts/<slug>/        one artifact (its entry; files beside it resolve)
 *
 * Projects are registered in `~/.kodi/projects.json` by `kodi artifacts` and `kodi
 * server`, and the server reads that file on every request, so a new project shows up
 * without a restart. Whoever needs the server and finds none starts it in the
 * background; `kodi server --install-service` starts it at boot instead.
 *
 * Read-only and local: bound to 127.0.0.1, it serves only files inside a registered
 * project's design folder, and refuses a Host header that is not the loopback
 * address (DNS rebinding).
 */

export const DEFAULT_SERVER_PORT = 41_000;
const HEALTH = '/__kodi/health';
const PROBE_TIMEOUT_MS = 800;
const START_TIMEOUT_MS = 8_000;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

/** kodi's per-user folder: `~/.kodi`, or `KODI_HOME`. */
export function kodiHome(): string {
  return process.env.KODI_HOME || join(homedir(), '.kodi');
}

/** The server's port: fixed, so every kodi on the machine finds the same one. */
export function serverPort(): number {
  const n = Number(process.env.KODI_SERVER_PORT);
  return Number.isInteger(n) && n > 0 && n < 65_536 ? n : DEFAULT_SERVER_PORT;
}

export interface DesignFolder {
  /** Absolute. */
  dir: string;
  /** Relative to the project root, as `paths.design` names it. */
  rel: string;
}

export function designFolder(root: string): DesignFolder {
  const rel = artifactPaths(loadBoardConfig(root)).design;
  return { dir: resolve(root, rel), rel };
}

// ── the project registry ────────────────────────────────────────────────────────

/** project slug → absolute project root. */
export type Registry = Record<string, string>;

function registryPath(): string {
  return join(kodiHome(), 'projects.json');
}

export function readRegistry(): Registry {
  try {
    const j = JSON.parse(readFileSync(registryPath(), 'utf-8')) as { projects?: Registry };
    return j.projects ?? {};
  } catch {
    return {};
  }
}

/** A stable short hash of a string (FNV-1a), hex. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** The slug a project root gets: its folder name, kebab-case. */
export function slugFor(root: string): string {
  return (
    basename(root)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'project'
  );
}

/**
 * Register a project and answer its slug. A project keeps the slug it was given; a
 * second project with the same folder name gets a short hash after it.
 */
export function registerProject(root: string): string {
  const registry = readRegistry();
  const known = Object.entries(registry).find(([, r]) => r === root);
  if (known) return known[0];
  let slug = slugFor(root);
  if (registry[slug]) slug = `${slug}-${shortHash(root).slice(0, 4)}`;
  registry[slug] = root;
  mkdirSync(kodiHome(), { recursive: true });
  writeFileSync(registryPath(), `${JSON.stringify({ projects: registry }, null, 2)}\n`, 'utf-8');
  return slug;
}

// ── serving ─────────────────────────────────────────────────────────────────────

/**
 * The file a request path names inside `dir`, or undefined when it is outside it —
 * through `..`, an encoded separator, or a symlink leading out.
 */
export function resolveInside(dir: string, urlPath: string): string | undefined {
  let rel: string;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (rel.includes('\0') || !existsSync(dir)) return undefined;
  const base = realpathSync(dir);
  const target = resolve(base, `.${rel.startsWith('/') ? rel : `/${rel}`}`);
  if (target !== base && !target.startsWith(base + sep)) return undefined;
  if (!existsSync(target)) return undefined;
  const real = realpathSync(target);
  if (real !== base && !real.startsWith(base + sep)) return undefined;
  return real;
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

function folderListing(dir: string, urlPath: string): string {
  const items = readdirSync(dir, { withFileTypes: true })
    .filter((d) => !d.name.startsWith('.'))
    .map((d) => {
      const slash = d.isDirectory() ? '/' : '';
      const href = `${urlPath.replace(/\/?$/, '/')}${encodeURIComponent(d.name)}${slash}`;
      return `<li><a href="${escHtml(href)}">${escHtml(d.name + slash)}</a></li>`;
    })
    .join('');
  return `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><title>${escHtml(urlPath)}</title>
<body style="font:14px ui-monospace,monospace;padding:24px"><ul>${items || '<li>empty</li>'}</ul></body>`;
}

function sendFile(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  file: string,
  urlPath: string,
) {
  if (statSync(file).isDirectory()) {
    res.writeHead(200, { 'content-type': TYPES['.html'] }).end(folderListing(file, urlPath));
    return;
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}

/** kodi's canvas runtime and viewer, shipped in the package's `assets/canvas/`. */
const CANVAS_ASSETS = fileURLToPath(new URL('../assets/canvas/', import.meta.url));
/** The shell every page shares, shipped in the package's `assets/shell/`. */
const SHELL_ASSETS = fileURLToPath(new URL('../assets/shell/', import.meta.url));

function sendAsset(res: http.ServerResponse, name: 'support.js' | 'viewer.js'): void {
  res
    .writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' })
    .end(readFileSync(join(CANVAS_ASSETS, name)));
}

function sendShell(res: http.ServerResponse, name: 'shell.css' | 'shell.js'): void {
  res
    .writeHead(200, {
      'content-type': name.endsWith('.css') ? TYPES['.css'] : TYPES['.js'],
      'cache-control': 'no-store',
    })
    .end(readFileSync(join(SHELL_ASSETS, name)));
}

/**
 * The artboards a `.dc.html` imports, recursively, by name → source. They come inlined
 * into the artboard, so a sandboxed artboard (an opaque origin) needs no fetch.
 */
export function importedArtboards(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  const dir = dirname(file);
  const visit = (html: string) => {
    for (const m of html.matchAll(/<dc-import\b[^>]*\bname="([^"]+)"/g)) {
      const name = m[1];
      if (name in out) continue;
      const child = resolveInside(dir, `/${name}.dc.html`);
      out[name] = child ? readFileSync(child, 'utf-8') : '';
      if (child) visit(out[name]);
    }
  };
  visit(readFileSync(file, 'utf-8'));
  return out;
}

/**
 * A canvas links its uploaded pictures and fonts as `/_blob/<id>`, from the site root.
 * Saved, they sit in the canvas folder as `_blob/<id>.<ext>`: point the links there.
 */
export function relinkBlobs(html: string, file: string, stop: string): string {
  let dir = dirname(file);
  let up = '';
  while (dir !== stop && dir.startsWith(stop) && !existsSync(join(dir, 'canvas.json'))) {
    dir = dirname(dir);
    up += '../';
  }
  return html.replace(/(["'(\s])\/_blob\//g, `$1${up || './'}_blob/`);
}

function sendArtboard(res: http.ServerResponse, file: string, stop: string): void {
  const html = relinkBlobs(readFileSync(file, 'utf-8'), file, stop);
  const json = JSON.stringify(importedArtboards(file)).replace(/</g, '\\u003c');
  const tag = `<script type="application/json" id="kodi-dc-sources">${json}</script>`;
  const at = /<head[^>]*>/i.exec(html);
  const out = at ? html.replace(at[0], () => `${at[0]}\n${tag}`) : `${tag}\n${html}`;
  res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(out);
}

/** `_blob/<id>` names a saved upload by its id: the file is `_blob/<id>.<ext>`. */
function savedBlob(dir: string, urlPath: string): string | undefined {
  const m = /^(.*\/_blob)\/([A-Za-z0-9_-]+)$/.exec(urlPath);
  if (!m) return undefined;
  const blobs = resolveInside(dir, m[1]);
  if (!blobs || !statSync(blobs).isDirectory()) return undefined;
  const name = readdirSync(blobs).find((f) => f.startsWith(`${m[2]}.`));
  return name ? join(blobs, name) : undefined;
}

function notFound(res: http.ServerResponse, what = 'not found'): void {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end(`${what}\n`);
}

function segment(s: string): string | undefined {
  try {
    return decodeURIComponent(s);
  } catch {
    return undefined;
  }
}

/** The kodi server. Not listening yet: the caller binds it to 127.0.0.1. */
export function createKodiServer(version: string, board = new Board(kodiHome())): http.Server {
  const server = http.createServer((req, res) => {
    const addr = server.address();
    const port = addr && typeof addr === 'object' ? addr.port : 0;
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(421, { 'content-type': 'text/plain' }).end('misdirected request\n');
      return;
    }
    const url = new URL(req.url ?? '/', 'http://kodi');
    const path = url.pathname;
    // The board: `/<project>/tickets…`, `/<project>/documents…` and its assets, its
    // server actions included.
    if (isBoardPath(path)) {
      board.serverUrl = `http://127.0.0.1:${port}`;
      // A project kodi does not know is the server's 404: the board would stream its
      // not-found page with a 200, its loading screen having started the answer.
      const project = boardProject(path);
      const name = project === undefined ? undefined : segment(project);
      const known =
        project === undefined || (name !== undefined && Object.hasOwn(readRegistry(), name));
      if (!known) notFound(res, `no project "${project}" on this kodi server`);
      else void board.forward(req, res);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    const query = url.searchParams;
    const address = `127.0.0.1:${port}`;

    if (path === HEALTH) {
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ app: 'kodi-server', version, pid: process.pid }));
      return;
    }
    if (path === '/__kodi/canvas/viewer.js') {
      sendAsset(res, 'viewer.js');
      return;
    }
    if (path === '/__kodi/shell.css' || path === '/__kodi/shell.js') {
      sendShell(res, path === '/__kodi/shell.css' ? 'shell.css' : 'shell.js');
      return;
    }
    if (path === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    const registry = readRegistry();
    const projects = () => projectsSummary(registry, (root) => designFolder(root).dir);
    if (path === '/') {
      res
        .writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
        .end(renderProjects(projects(), address));
      return;
    }
    // Every project with what it holds, for the board's sidebar.
    if (path === '/__kodi/projects.json') {
      res
        .writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        .end(JSON.stringify({ projects: projects(), address }));
      return;
    }

    // What the board draws: the tickets and the documents of one project, and one
    // document whole, as JSON.
    const data = /^\/__kodi\/projects\/([^/]+)\/(board|documents|documents\/([^/]+))\.json$/.exec(
      path,
    );
    if (data) {
      const name = segment(data[1]);
      const root = name === undefined ? undefined : registry[name];
      if (root === undefined || !Object.hasOwn(registry, name!) || !existsSync(root)) {
        notFound(res, `no project "${data[1]}" on this kodi server`);
        return;
      }
      const json = (body: unknown, status = 200) =>
        res
          .writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          .end(JSON.stringify(body));
      const artifact = data[3] === undefined ? undefined : segment(data[3]);
      Promise.resolve()
        .then((): unknown => {
          if (data[2] === 'board') return boardModel(root);
          if (data[2] === 'documents') return documentsModel(root);
          return artifactModel(root, artifact ?? '');
        })
        .then((body) =>
          body === undefined
            ? json({ error: `no document "${artifact ?? data[3]}" in this project` }, 404)
            : json(body),
        )
        .catch((e) => json({ error: e instanceof Error ? e.message : String(e) }, 500));
      return;
    }

    const m = /^\/([^/]+)\/artifacts(?:\/([^/]*)(\/.*)?)?$/.exec(path);
    const project = m && segment(m[1]);
    const root = project ? registry[project] : undefined;
    if (!m || !project || !root || !existsSync(root)) {
      notFound(res, project ? `no project "${project}" on this kodi server` : 'not found');
      return;
    }
    const folder = designFolder(root);
    const [, , rawSlug, rest] = m;

    // /<project>/artifacts and /<project>/artifacts/ → the gallery.
    if (!rawSlug) {
      const html = renderGallery(listArtifacts(folder.dir), {
        project,
        designRel: folder.rel,
        address,
        projects: projects(),
      });
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(html);
      return;
    }
    const slug = segment(rawSlug);
    const artifact = slug ? listArtifacts(folder.dir).find((a) => a.slug === slug) : undefined;
    if (!slug || !artifact) {
      notFound(res, `no artifact "${slug ?? rawSlug}" in ${project}`);
      return;
    }
    // /<project>/artifacts/<slug> → with the slash, so the entry's relative links resolve.
    if (rest === undefined) {
      res.writeHead(301, { location: artifactPath(project, slug) }).end();
      return;
    }
    // A file beside the entry.
    if (rest !== '/') {
      const file = resolveInside(folder.dir, `/${rawSlug}${rest}`);
      const blob = file ? undefined : savedBlob(folder.dir, `/${rawSlug}${rest}`);
      if (file && file.endsWith('.dc.html')) sendArtboard(res, file, join(folder.dir, slug));
      else if (file || blob) sendFile(req, res, (file ?? blob)!, path);
      // An artboard's `./support.js` is kodi's runtime unless the canvas ships its own.
      else if (rest.endsWith('/support.js')) sendAsset(res, 'support.js');
      else notFound(res);
      return;
    }
    // /<project>/artifacts/<slug>/ → the artifact itself.
    const e = artifact.entry;
    if (e.kind === 'canvas') {
      const file = resolveInside(folder.dir, `/${slug}/${e.file}`);
      let canvas: unknown;
      try {
        canvas = JSON.parse(readFileSync(file ?? '', 'utf-8'));
      } catch {
        notFound(res, `${slug}/${e.file} is not a readable canvas`);
        return;
      }
      const dir = e.file.slice(0, -'canvas.json'.length);
      const html = renderCanvasViewer({
        canvas,
        base: `${path}${dir.split('/').filter(Boolean).map(encodeURIComponent).join('/')}${dir ? '/' : ''}`,
        project,
        artifact,
        embed: query.get('embed') === '1',
        projects: projects(),
        address,
      });
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(html);
      return;
    }
    if (e.kind === 'link') {
      res.writeHead(302, { location: e.url }).end();
      return;
    }
    if (e.kind === 'none') {
      res
        .writeHead(200, { 'content-type': TYPES['.html'] })
        .end(folderListing(join(folder.dir, slug), path));
      return;
    }
    // An entry in a subfolder is redirected to, so its own relative links resolve.
    if (e.file.includes('/')) {
      const to = `${path}${e.file.split('/').map(encodeURIComponent).join('/')}`;
      res.writeHead(302, { location: to }).end();
      return;
    }
    const file = resolveInside(folder.dir, `/${slug}/${e.file}`);
    if (file) sendFile(req, res, file, path);
    else notFound(res);
  });
  // The board is this server's child: it stops with it.
  server.on('close', () => board.stop());
  return server;
}

export interface Health {
  app: 'kodi-server';
  version: string;
  pid: number;
}

/** The kodi server answering on `port`, or undefined when none does. */
export function probeServer(port = serverPort()): Promise<Health | undefined> {
  return new Promise((done) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: HEALTH, timeout: PROBE_TIMEOUT_MS },
      (res) => {
        let body = '';
        res.setEncoding('utf-8');
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            const j = JSON.parse(body) as Partial<Health>;
            done(j.app === 'kodi-server' ? (j as Health) : undefined);
          } catch {
            done(undefined);
          }
        });
      },
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(undefined));
  });
}

export function serverUrl(port = serverPort()): string {
  return `http://127.0.0.1:${port}`;
}

async function waitFor(check: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  return false;
}

/** The kodi entry script this process runs from, to start the server with. */
function cliEntry(): string {
  return realpathSync(process.argv[1]);
}

function spawnBackground(): string {
  mkdirSync(kodiHome(), { recursive: true });
  const log = join(kodiHome(), 'server.log');
  const fd = openSync(log, 'a');
  const child = spawn(process.execPath, [cliEntry(), 'server', '--foreground'], {
    cwd: homedir(),
    detached: true,
    stdio: ['ignore', fd, fd],
    env: { ...process.env, KODI_NO_AUTO_UPDATE: '1' },
  });
  child.unref();
  return log;
}

/** True when the boot service is installed (then it, not kodi, owns the server). */
export function serviceInstalled(): boolean {
  if (process.platform === 'linux') return existsSync(join(systemdDir(), SYSTEMD_UNIT));
  if (process.platform === 'darwin') return existsSync(launchdPlistPath());
  return false;
}

function restartService(): void {
  if (process.platform === 'linux') execRead(['systemctl', '--user', 'restart', SYSTEMD_UNIT]);
  else execRead(['launchctl', 'kickstart', '-k', `gui/${process.getuid?.()}/${LAUNCHD_LABEL}`]);
}

/**
 * The running kodi server's URL. None answering, it is started in the background: it
 * outlives this command on purpose (one server for every project) and logs to
 * `~/.kodi/server.log`. One answering from an older kodi is restarted on this one, so
 * an update reaches the server too: through the boot service when it is installed,
 * else by stopping it and starting this version in its place.
 */
export async function ensureServer(version: string): Promise<string> {
  const port = serverPort();
  const url = serverUrl(port);
  const running = await probeServer(port);
  if (running && !isNewerVersion(version, running.version)) return url;

  if (running) {
    if (serviceInstalled()) restartService();
    else await stopServer(port);
  }
  // Whenever this kodi (re)starts the server, the per-project galleries of 1.13.0 go.
  await stopLegacyGalleries();
  let log = join(kodiHome(), 'server.log');
  if (!running || !serviceInstalled()) log = spawnBackground();

  const up = await waitFor(async () => !!(await probeServer(port)), START_TIMEOUT_MS);
  if (!up) {
    throw new Error(
      `the kodi server did not start on port ${port}. See ${log}` +
        ` (another program on that port? set KODI_SERVER_PORT).`,
    );
  }
  const now = await probeServer(port);
  if (now && isNewerVersion(version, now.version)) {
    // The service runs another kodi install than this one: say so, once per start.
    process.stderr.write(
      `kodi: the kodi server runs ${now.version}, not ${version}. ` +
        'Run `kodi server --install-service` from this kodi to move it.\n',
    );
  }
  return url;
}

// ── 1.13.0's per-project galleries ──────────────────────────────────────────────

/** 1.13.0 served each project on its own port in 41000–41999, as `kodi-artifacts`. */
const LEGACY_PORTS = { from: 41_000, to: 41_999 };

function probeLegacy(port: number): Promise<string | undefined> {
  return new Promise((done) => {
    const req = http.get({ host: '127.0.0.1', port, path: HEALTH, timeout: 400 }, (res) => {
      let body = '';
      res.setEncoding('utf-8');
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const j = JSON.parse(body) as { app?: string; dir?: string };
          done(j.app === 'kodi-artifacts' ? (j.dir ?? '') : undefined);
        } catch {
          done(undefined);
        }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(undefined));
  });
}

/** The ports in the legacy range something is listening on, from the kernel's table. */
function listeningPorts(): number[] {
  if (process.platform !== 'linux') return [];
  const ports = new Set<number>();
  for (const table of ['/proc/net/tcp', '/proc/net/tcp6']) {
    try {
      for (const line of readFileSync(table, 'utf-8').split('\n').slice(1)) {
        const f = line.trim().split(/\s+/);
        if (f[3] === '0A') ports.add(parseInt(f[1].split(':')[1], 16));
      }
    } catch {
      /* no such table */
    }
  }
  return [...ports].filter((p) => p >= LEGACY_PORTS.from && p <= LEGACY_PORTS.to);
}

/** The pid listening on `port`: from /proc on Linux, from lsof on macOS. */
export function listenerPid(port: number): number | undefined {
  if (process.platform === 'darwin') {
    try {
      const out = execRead(['lsof', '-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t']).trim();
      return Number(out.split('\n')[0]) || undefined;
    } catch {
      return undefined;
    }
  }
  if (process.platform !== 'linux') return undefined;
  const hex = port.toString(16).toUpperCase().padStart(4, '0');
  const inodes = new Set<string>();
  for (const table of ['/proc/net/tcp', '/proc/net/tcp6']) {
    try {
      for (const line of readFileSync(table, 'utf-8').split('\n').slice(1)) {
        const f = line.trim().split(/\s+/);
        if (f[3] === '0A' && f[1]?.endsWith(`:${hex}`)) inodes.add(f[9]);
      }
    } catch {
      /* no such table */
    }
  }
  for (const pid of readdirSync('/proc').filter((d) => /^\d+$/.test(d))) {
    let fds: string[];
    try {
      fds = readdirSync(`/proc/${pid}/fd`);
    } catch {
      continue; // another user's process
    }
    for (const fd of fds) {
      try {
        const link = readlinkSync(`/proc/${pid}/fd/${fd}`);
        const inode = /^socket:\[(\d+)\]$/.exec(link)?.[1];
        if (inode && inodes.has(inode)) return Number(pid);
      } catch {
        /* closed meanwhile */
      }
    }
  }
  return undefined;
}

/**
 * Stop the per-project galleries 1.13.0 left running (`kodi artifacts --gallery` in a
 * terminal, or its per-project service): each answers `kodi-artifacts` on its health
 * path. Answers what it stopped. `only` limits the ports looked at.
 */
export async function stopLegacyGalleries(only?: number[]): Promise<string[]> {
  const everyPort = Array.from(
    { length: LEGACY_PORTS.to - LEGACY_PORTS.from + 1 },
    (_, i) => LEGACY_PORTS.from + i,
  );
  const candidates = only ?? (process.platform === 'linux' ? listeningPorts() : everyPort);
  const stopped: string[] = [];
  for (const port of candidates) {
    if (port === serverPort()) continue;
    const dir = await probeLegacy(port);
    if (dir === undefined) continue;
    const pid = listenerPid(port);
    if (!pid) {
      process.stderr.write(
        `kodi: an old kodi gallery for ${dir} still runs on port ${port}; press Ctrl+C in its terminal.\n`,
      );
      continue;
    }
    process.kill(pid, 'SIGTERM');
    stopped.push(`${dir} (port ${port})`);
  }
  if (stopped.length) {
    process.stderr.write(`kodi: stopped the old kodi gallery for ${stopped.join(', ')}.\n`);
  }
  return stopped;
}

/** Stop the running kodi server. Answers its pid, or undefined when none ran. */
export async function stopServer(port = serverPort()): Promise<number | undefined> {
  const h = await probeServer(port);
  if (!h) return undefined;
  process.kill(h.pid, 'SIGTERM');
  await waitFor(async () => !(await probeServer(port)), 5_000);
  return h.pid;
}

/** Serve in this process until SIGINT/SIGTERM: what the background start and the service run. */
export async function runServer(version: string, port = serverPort()): Promise<void> {
  const board = new Board(kodiHome());
  const server = createKodiServer(version, board);
  await new Promise<void>((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', fail);
      ok();
    });
  });
  process.stdout.write(`kodi server ${version} at ${serverUrl(port)}. To stop it, press Ctrl+C.\n`);
  await new Promise<void>((done) => {
    const stop = () => {
      process.off('exit', stop);
      board.stop(); // at once: on exit, nothing asynchronous runs any more
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      server.close(() => done());
      server.closeAllConnections();
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    // Never let the board outlive the server.
    process.on('exit', stop);
  });
}

/** The registered project `cwd` is in, registering it, or undefined outside a project. */
export function currentProject(root: string): string | undefined {
  return existsSync(stateFilePath(root)) || existsSync(join(root, '.git'))
    ? registerProject(root)
    : undefined;
}

// ── the boot service ────────────────────────────────────────────────────────────

export const SYSTEMD_UNIT = 'kodi-server.service';
export const LAUNCHD_LABEL = 'dev.kodi.server';

export interface ServiceSpec {
  /** The node binary and the kodi entry script. */
  node: string;
  cli: string;
  home: string;
}

/** systemd quoting: double quotes, `\` and `"` escaped, `%` and `$` doubled. */
function sdQuote(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
}

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function systemdUnit(spec: ServiceSpec): string {
  return `[Unit]
Description=kodi server (artifacts of every kodi project)

[Service]
Type=simple
WorkingDirectory=${spec.home.replace(/%/g, '%%')}
ExecStart=${[spec.node, spec.cli, 'server', '--foreground'].map(sdQuote).join(' ')}
Environment=KODI_NO_AUTO_UPDATE=1
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`;
}

export function launchdPlist(spec: ServiceSpec): string {
  const args = [spec.node, spec.cli, 'server', '--foreground']
    .map((a) => `    <string>${xml(a)}</string>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LAUNCHD_LABEL}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>WorkingDirectory</key>
  <string>${xml(spec.home)}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>KODI_NO_AUTO_UPDATE</key>
    <string>1</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
</dict>
</plist>
`;
}

function systemdDir(): string {
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'systemd', 'user');
}

function launchdPlistPath(): string {
  return join(homedir(), 'Library', 'LaunchAgents', `${LAUNCHD_LABEL}.plist`);
}

/** 1.13.0 installed one `kodi-artifacts-<id>.service` per project: the server replaces them. */
function removeLegacyUnits(): string[] {
  const dir = systemdDir();
  if (!existsSync(dir)) return [];
  const legacy = readdirSync(dir).filter((f) => /^kodi-artifacts-[0-9a-f]{8}\.service$/.test(f));
  for (const unit of legacy) {
    try {
      execRead(['systemctl', '--user', 'disable', '--now', unit]);
    } catch {
      /* already stopped or never enabled */
    }
    rmSync(join(dir, unit));
  }
  return legacy;
}

/**
 * Keep the kodi server running from boot: a systemd user unit on Linux, a launchd
 * agent on macOS. A server already running in the background is stopped first, so
 * the service can take the port.
 */
export async function installService(): Promise<string> {
  const spec: ServiceSpec = { node: process.execPath, cli: cliEntry(), home: homedir() };
  let name: string;
  let logs: string;
  let when: string;
  if (process.platform === 'linux') {
    name = SYSTEMD_UNIT;
    const legacy = removeLegacyUnits();
    if (legacy.length) process.stdout.write(`Removed the per-project ${legacy.join(', ')}.\n`);
    await stopServer();
    await stopLegacyGalleries();
    mkdirSync(systemdDir(), { recursive: true });
    writeFileSync(join(systemdDir(), name), systemdUnit(spec), 'utf-8');
    execRead(['systemctl', '--user', 'daemon-reload']);
    execRead(['systemctl', '--user', 'enable', name]);
    execRead(['systemctl', '--user', 'restart', name]);
    logs = `journalctl --user -u ${name}`;
    when =
      `starts with your user session.\n` +
      `To start it at boot before you log in: loginctl enable-linger ${process.env.USER ?? '$USER'}`;
  } else if (process.platform === 'darwin') {
    name = LAUNCHD_LABEL;
    const plist = launchdPlistPath();
    mkdirSync(dirname(plist), { recursive: true });
    if (existsSync(plist)) execRead(['launchctl', 'unload', '-w', plist]);
    await stopServer();
    writeFileSync(plist, launchdPlist(spec), 'utf-8');
    execRead(['launchctl', 'load', '-w', plist]);
    logs = `log show --predicate 'process == "node"' --last 5m`;
    when = 'starts when you log in.';
  } else {
    throw new Error(
      `--install-service supports Linux (systemd) and macOS (launchd), not ${process.platform}. ` +
        'Without it, kodi starts the server in the background when it needs one.',
    );
  }
  const port = serverPort();
  if (!(await waitFor(async () => !!(await probeServer(port)), START_TIMEOUT_MS))) {
    throw new Error(
      `installed ${name}, but the kodi server does not answer on port ${port}. Logs: ${logs}`,
    );
  }
  return `Installed ${name}: the kodi server runs at ${serverUrl(port)} and ${when}`;
}

export async function uninstallService(): Promise<string> {
  if (process.platform === 'linux') {
    const file = join(systemdDir(), SYSTEMD_UNIT);
    if (!existsSync(file)) return 'The kodi server service is not installed.';
    execRead(['systemctl', '--user', 'disable', '--now', SYSTEMD_UNIT]);
    rmSync(file);
    execRead(['systemctl', '--user', 'daemon-reload']);
    return `Removed ${SYSTEMD_UNIT}.`;
  }
  if (process.platform === 'darwin') {
    const plist = launchdPlistPath();
    if (!existsSync(plist)) return 'The kodi server service is not installed.';
    execRead(['launchctl', 'unload', '-w', plist]);
    rmSync(plist);
    return `Removed ${LAUNCHD_LABEL}.`;
  }
  throw new Error(`--uninstall-service supports Linux and macOS, not ${process.platform}.`);
}
