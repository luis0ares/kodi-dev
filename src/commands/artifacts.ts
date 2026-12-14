import {
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { homedir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Command } from 'commander';
import { artifactPaths, findProjectRoot, loadBoardConfig } from '../config.js';
import { execRead } from '../exec.js';
import { readlinePrompter, type Prompter } from '../prompt.js';
import { type Artifact, assetPath, humanDate, listArtifacts, renderGallery } from '../artifacts.js';
import { openBrowser } from './serve.js';

/**
 * `kodi artifacts` — the design folder (`paths.design`), at a glance.
 *
 * Interactive: a list whose first choice opens the gallery in the browser (every
 * artifact as a card with a live miniature) and whose other choices open one artifact
 * directly. `kodi artifacts <slug>` opens one without the list.
 *
 * The gallery is a node:http server bound to 127.0.0.1 only, on a port derived from the
 * project's design folder, so `--install-service` can keep it up from boot (a systemd
 * user unit, or a launchd agent on macOS) and every later `kodi artifacts` reuses it.
 * It is read-only: it serves files inside the design folder and nothing else, and it
 * refuses any Host header that is not the loopback address (DNS rebinding).
 */

const HEALTH = '/__kodi/health';
const PROBE_TIMEOUT_MS = 800;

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

export interface DesignFolder {
  /** Absolute. */
  dir: string;
  /** Relative to the project root, as `paths.design` names it. */
  rel: string;
}

export function designFolder(cwd = process.cwd()): DesignFolder {
  const root = findProjectRoot(cwd);
  const rel = artifactPaths(loadBoardConfig(root)).design;
  return { dir: resolve(root, rel), rel };
}

/** A stable id for a design folder: names its service and picks its port. */
export function folderId(dir: string): string {
  let h = 0x811c9dc5;
  for (const ch of dir) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** The project's gallery port: the same every run, so the service and the CLI meet. */
export function projectPort(dir: string): number {
  return 41_000 + (parseInt(folderId(dir), 16) % 1000);
}

/**
 * The file a request path names inside the design folder, or undefined when it is
 * outside it — through `..`, an encoded separator, or a symlink leading out.
 */
export function resolveInside(designDir: string, urlPath: string): string | undefined {
  let rel: string;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (rel.includes('\0')) return undefined;
  const base = realpathSync(designDir);
  const target = resolve(base, `.${rel.startsWith('/') ? rel : `/${rel}`}`);
  if (target !== base && !target.startsWith(base + sep)) return undefined;
  if (!existsSync(target)) return undefined;
  const real = realpathSync(target);
  if (real !== base && !real.startsWith(base + sep)) return undefined;
  return real;
}

function folderListing(dir: string, urlPath: string): string {
  const items = readdirSync(dir, { withFileTypes: true })
    .filter((d) => !d.name.startsWith('.'))
    .map((d) => {
      const name = d.isDirectory() ? `${d.name}/` : d.name;
      const href = `${urlPath.replace(/\/?$/, '/')}${encodeURIComponent(d.name)}${d.isDirectory() ? '/' : ''}`;
      return `<li><a href="${href}">${name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a></li>`;
    })
    .join('');
  return `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><title>${urlPath.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>
<body style="font:14px ui-monospace,monospace;padding:24px"><ul>${items || '<li>empty</li>'}</ul></body>`;
}

/** The gallery server. Not listening yet: the caller binds it to 127.0.0.1. */
export function createGalleryServer(folder: DesignFolder): http.Server {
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

    if (path === HEALTH) {
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ app: 'kodi-artifacts', dir: folder.dir }));
      return;
    }
    if (path === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    if (path === '/') {
      const html = renderGallery(listArtifacts(folder.dir), {
        designRel: folder.rel,
        address: `127.0.0.1:${port}`,
      });
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store' }).end(html);
      return;
    }
    if (!path.startsWith('/a/') || !existsSync(folder.dir)) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found\n');
      return;
    }
    const file = resolveInside(folder.dir, path.slice(2));
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found\n');
      return;
    }
    if (statSync(file).isDirectory()) {
      res.writeHead(200, { 'content-type': TYPES['.html'] }).end(folderListing(file, path));
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  });
  return server;
}

/** The design folder a kodi gallery on `port` serves, or undefined when none answers. */
export function probeGallery(port: number): Promise<string | undefined> {
  return new Promise((done) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: HEALTH, timeout: PROBE_TIMEOUT_MS },
      (res) => {
        let body = '';
        res.setEncoding('utf-8');
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            const j = JSON.parse(body) as { app?: string; dir?: string };
            done(j.app === 'kodi-artifacts' ? j.dir : undefined);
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

function listen(server: http.Server, port: number): Promise<number> {
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', fail);
      const addr = server.address();
      ok(addr && typeof addr === 'object' ? addr.port : port);
    });
  });
}

/** The URL of this project's gallery when one is already running, else undefined. */
async function runningGallery(folder: DesignFolder, port: number): Promise<string | undefined> {
  return (await probeGallery(port)) === folder.dir ? `http://127.0.0.1:${port}` : undefined;
}

/**
 * Open the gallery: reuse the one already up on the project's port (the service, or
 * another terminal), else serve it here in the foreground until Ctrl+C.
 */
async function gallery(folder: DesignFolder, o: { port?: number; open: boolean }): Promise<void> {
  const want = o.port ?? projectPort(folder.dir);
  const running = await runningGallery(folder, want);
  if (running) {
    process.stdout.write(`Artifacts gallery already running at ${running}.\n`);
    if (o.open) openBrowser(running);
    return;
  }

  const server = createGalleryServer(folder);
  let port: number;
  try {
    port = await listen(server, want);
  } catch (err) {
    // Taken by something else: an explicit --port is an error, the derived one is not.
    if (o.port !== undefined || (err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err;
    port = await listen(server, 0);
  }
  const url = `http://127.0.0.1:${port}`;
  process.stdout.write(`Artifacts gallery at ${url}. To stop the server, press Ctrl+C.\n`);
  if (o.open && !process.env.KODI_NO_OPEN) openBrowser(url);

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

/**
 * Open one artifact directly: its link, or its entry file — through the running
 * gallery when there is one (relative assets resolve, and a WSL browser can reach
 * it), else as a file.
 */
async function openOne(folder: DesignFolder, a: Artifact, port: number): Promise<void> {
  let target: string;
  if (a.entry.kind === 'link') {
    target = a.entry.url;
  } else {
    const file = a.entry.kind === 'none' ? '' : a.entry.file;
    const running = await runningGallery(folder, port);
    target = running
      ? `${running}${assetPath(a.slug, file)}`
      : pathToFileURL(join(folder.dir, a.slug, file)).href;
  }
  const shown =
    a.entry.kind === 'link'
      ? target
      : `${folder.rel}/${a.slug}/${a.entry.kind === 'none' ? '' : a.entry.file}`;
  process.stdout.write(`Opened ${shown}\n`);
  if (!process.env.KODI_NO_OPEN) openBrowser(target);
}

/** One line per artifact, aligned: slug, status, date, and what is notable. */
export function artifactLines(artifacts: Artifact[]): string[] {
  const w = Math.max(0, ...artifacts.map((a) => a.slug.length));
  return artifacts.map((a) => {
    const notes = [
      a.staleSince ? 'stale' : '',
      a.entry.kind === 'link' ? 'link' : '',
      a.entry.kind === 'none' ? 'no preview' : '',
    ].filter(Boolean);
    return [a.slug.padEnd(w), a.status.padEnd(8), humanDate(a.date).padStart(11), ...notes]
      .join('   ')
      .trimEnd();
  });
}

export const GALLERY_CHOICE = 'The gallery, in the browser';

/** The interactive list: the gallery first, then each artifact. */
export async function pick(
  prompter: Prompter,
  folder: DesignFolder,
  artifacts: Artifact[],
): Promise<Artifact | 'gallery'> {
  const lines = artifactLines(artifacts);
  const choice = await prompter.select(
    `Open what? ${folder.rel} · ${artifacts.length} artifact${artifacts.length === 1 ? '' : 's'}`,
    [GALLERY_CHOICE, ...lines],
  );
  const i = lines.indexOf(choice);
  return i < 0 ? 'gallery' : artifacts[i];
}

// ── the boot service ────────────────────────────────────────────────────────────

export interface ServiceSpec {
  id: string;
  folder: DesignFolder;
  /** The project root: the service's working directory. */
  root: string;
  port: number;
  /** The node binary and the kodi entry script. */
  node: string;
  cli: string;
}

/** systemd quoting: double quotes, `\` and `"` escaped, `%` doubled, `$` doubled. */
function sdQuote(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%').replace(/\$/g, '$$$$')}"`;
}

function xml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function serviceArgs(spec: ServiceSpec): string[] {
  return [spec.node, spec.cli, 'artifacts', '--gallery', '--no-open', '--port', String(spec.port)];
}

export function systemdUnit(spec: ServiceSpec): string {
  return `[Unit]
Description=kodi artifacts gallery for ${spec.folder.dir.replace(/%/g, '%%')}

[Service]
Type=simple
WorkingDirectory=${spec.root.replace(/%/g, '%%')}
ExecStart=${serviceArgs(spec).map(sdQuote).join(' ')}
Environment=KODI_NO_AUTO_UPDATE=1 KODI_NO_OPEN=1
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`;
}

export function launchdPlist(spec: ServiceSpec, label: string): string {
  const args = serviceArgs(spec)
    .map((a) => `    <string>${xml(a)}</string>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${label}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>WorkingDirectory</key>
  <string>${xml(spec.root)}</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>KODI_NO_AUTO_UPDATE</key>
    <string>1</string>
    <key>KODI_NO_OPEN</key>
    <string>1</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
`;
}

function serviceSpec(folder: DesignFolder, port: number): ServiceSpec {
  return {
    id: folderId(folder.dir),
    folder,
    root: findProjectRoot(),
    port,
    node: process.execPath,
    cli: realpathSync(process.argv[1]),
  };
}

/** Wait for the service's gallery to answer, bounded: the unit can start and still fail. */
async function waitForGallery(
  folder: DesignFolder,
  port: number,
  timeoutMs = 8_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await runningGallery(folder, port)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function installService(folder: DesignFolder, port: number): Promise<void> {
  const spec = serviceSpec(folder, port);
  let name: string;
  let logs: string;
  let when: string;
  if (process.platform === 'linux') {
    name = `kodi-artifacts-${spec.id}.service`;
    const dir = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'systemd', 'user');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), systemdUnit(spec), 'utf-8');
    execRead(['systemctl', '--user', 'daemon-reload']);
    execRead(['systemctl', '--user', 'enable', name]);
    execRead(['systemctl', '--user', 'restart', name]);
    logs = `journalctl --user -u ${name}`;
    when =
      `starts with your user session.\n` +
      `To start it at boot before you log in: loginctl enable-linger ${process.env.USER ?? '$USER'}`;
  } else if (process.platform === 'darwin') {
    name = `dev.kodi.artifacts.${spec.id}`;
    const dir = join(homedir(), 'Library', 'LaunchAgents');
    const plist = join(dir, `${name}.plist`);
    mkdirSync(dir, { recursive: true });
    if (existsSync(plist)) execRead(['launchctl', 'unload', '-w', plist]);
    writeFileSync(plist, launchdPlist(spec, name), 'utf-8');
    execRead(['launchctl', 'load', '-w', plist]);
    logs = `log show --predicate 'process == "node"' --last 5m`;
    when = 'starts when you log in.';
  } else {
    throw new Error(
      `--install-service supports Linux (systemd) and macOS (launchd), not ${process.platform}. ` +
        `Run \`kodi artifacts --gallery\` instead.`,
    );
  }
  if (!(await waitForGallery(folder, port))) {
    throw new Error(
      `installed ${name}, but its gallery does not answer on port ${port}. Logs: ${logs}`,
    );
  }
  process.stdout.write(
    `Installed ${name}: the gallery runs at http://127.0.0.1:${port} and ${when}\n`,
  );
}

function uninstallService(folder: DesignFolder): void {
  const id = folderId(folder.dir);
  if (process.platform === 'linux') {
    const unit = `kodi-artifacts-${id}.service`;
    const file = join(
      process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
      'systemd',
      'user',
      unit,
    );
    if (!existsSync(file)) {
      process.stdout.write(`No gallery service is installed for ${folder.rel}.\n`);
      return;
    }
    execRead(['systemctl', '--user', 'disable', '--now', unit]);
    rmSync(file);
    execRead(['systemctl', '--user', 'daemon-reload']);
    process.stdout.write(`Removed ${unit}.\n`);
    return;
  }
  if (process.platform === 'darwin') {
    const label = `dev.kodi.artifacts.${id}`;
    const plist = join(homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
    if (!existsSync(plist)) {
      process.stdout.write(`No gallery service is installed for ${folder.rel}.\n`);
      return;
    }
    execRead(['launchctl', 'unload', '-w', plist]);
    rmSync(plist);
    process.stdout.write(`Removed ${label}.\n`);
    return;
  }
  throw new Error(`--uninstall-service supports Linux and macOS, not ${process.platform}.`);
}

function parsePort(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65_535) {
    throw new Error(`invalid --port "${raw}" (expected an integer 1..65535)`);
  }
  return n;
}

export function registerArtifactsCommand(
  program: Command,
  prompter: () => Prompter = readlinePrompter,
): void {
  program
    .command('artifacts')
    .description(
      'List the design artifacts; open the gallery in the browser, or one artifact directly',
    )
    .argument('[slug]', 'open this artifact directly')
    .option('--gallery', 'open the gallery without asking')
    .option('--list', 'print the artifacts and exit')
    .option('--no-open', 'with --gallery: serve without opening a browser')
    .option('--port <n>', 'the gallery port (default: one fixed per project)')
    .option(
      '--install-service',
      'keep the gallery running from boot (systemd user unit / launchd agent)',
    )
    .option('--uninstall-service', 'remove that service')
    .action(async (slug: string | undefined, o) => {
      const folder = designFolder();
      const port = o.port !== undefined ? parsePort(String(o.port)) : projectPort(folder.dir);

      if (o.installService) return installService(folder, port);
      if (o.uninstallService) return uninstallService(folder);
      if (o.gallery)
        return gallery(folder, { port: o.port !== undefined ? port : undefined, open: o.open });

      const artifacts = listArtifacts(folder.dir);
      if (slug) {
        const a = artifacts.find((x) => x.slug === slug.replace(/\/+$/, ''));
        if (!a) {
          throw new Error(
            `no artifact "${slug}" in ${folder.rel}/` +
              (artifacts.length
                ? `: ${artifacts.map((x) => x.slug).join(', ')}`
                : ' (it has none yet)'),
          );
        }
        return openOne(folder, a, port);
      }

      if (o.list || !process.stdin.isTTY) {
        if (artifacts.length === 0) {
          process.stdout.write(
            `No artifacts in ${folder.rel}/ yet. Run /kodi-design <story> to make one.\n`,
          );
          return;
        }
        process.stdout.write(`${artifactLines(artifacts).join('\n')}\n`);
        return;
      }

      if (artifacts.length === 0) {
        process.stdout.write(
          `No artifacts in ${folder.rel}/ yet. Run /kodi-design <story> to make one. Opening the empty gallery.\n`,
        );
        return gallery(folder, { open: o.open });
      }
      const choice = await pick(prompter(), folder, artifacts);
      if (choice === 'gallery')
        return gallery(folder, { port: o.port !== undefined ? port : undefined, open: o.open });
      return openOne(folder, choice, port);
    });
}
