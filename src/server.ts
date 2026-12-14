import { spawn } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { artifactPath, listArtifacts, renderGallery, renderProjects } from './artifacts.js';
import { artifactPaths, loadBoardConfig, stateFilePath } from './config.js';
import { execRead } from './exec.js';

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
export function createKodiServer(version: string): http.Server {
  const server = http.createServer((req, res) => {
    const addr = server.address();
    const port = addr && typeof addr === 'object' ? addr.port : 0;
    const host = req.headers.host ?? '';
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(421, { 'content-type': 'text/plain' }).end('misdirected request\n');
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    const path = (req.url ?? '/').split('?')[0];
    const address = `127.0.0.1:${port}`;

    if (path === HEALTH) {
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ app: 'kodi-server', version, pid: process.pid }));
      return;
    }
    if (path === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    const registry = readRegistry();
    if (path === '/') {
      const projects = Object.entries(registry)
        .filter(([, root]) => existsSync(root))
        .map(([slug, root]) => ({
          slug,
          root,
          artifacts: listArtifacts(designFolder(root).dir).length,
        }))
        .sort((a, b) => a.slug.localeCompare(b.slug));
      res
        .writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' })
        .end(renderProjects(projects, address));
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
      if (file) sendFile(req, res, file, path);
      else notFound(res);
      return;
    }
    // /<project>/artifacts/<slug>/ → the artifact itself.
    const e = artifact.entry;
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

/**
 * The running kodi server's URL, starting it in the background when none answers.
 * The background server outlives this command on purpose (it is the one server for
 * every project) and logs to `~/.kodi/server.log`.
 */
export async function ensureServer(): Promise<string> {
  const port = serverPort();
  if (await probeServer(port)) return serverUrl(port);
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
  if (!(await waitFor(async () => !!(await probeServer(port)), START_TIMEOUT_MS))) {
    throw new Error(
      `the kodi server did not start on port ${port}. See ${log}` +
        ` (another program on that port? set KODI_SERVER_PORT).`,
    );
  }
  return serverUrl(port);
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
  const server = createKodiServer(version);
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
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      server.close(() => done());
      server.closeAllConnections();
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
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
