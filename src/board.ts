import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The local board (the tickets of every project, `/<project>/tickets`) behind the
 * kodi server. The board is its own Next app, built into `board-dist/`; the kodi
 * server starts it the first time a board page is asked for, on a free loopback
 * port, and forwards to it every `/<project>/tickets…` request and the board's
 * `/_next/…` assets.
 *
 * Security posture (as when it ran alone, with the former `kodi tickets serve`):
 *   - Loopback only: the board binds `HOSTNAME=127.0.0.1` (Next standalone binds
 *     `0.0.0.0` otherwise), on a port nothing outside this machine reaches.
 *   - No shell: `spawn(argv)` under `process.execPath`, never the string 'node'.
 *   - `board-dist/server.js` resolves package-relative from `import.meta.url`,
 *     never from cwd, the project or an env var.
 *   - An explicit env allowlist: no secret-bearing variable reaches the board.
 *   - It is the kodi server's child: it stops when the server stops.
 */

/** How long to wait for the board to accept connections before giving up. */
const LISTEN_TIMEOUT_MS = 15_000;
const PROBE_INTERVAL_MS = 200;

/**
 * The compiled board entrypoint, relative to the INSTALLED CLI package: from
 * `dist/index.js` → `../board-dist/server.js`, from `src/*.ts` (dev, tests) →
 * `../board-dist/server.js` as well. Throws when the board has not been built.
 */
export function resolveBoardServer(): string {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(moduleDir, '..', 'board-dist', 'server.js'),
    resolve(moduleDir, '..', '..', 'board-dist', 'server.js'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error('the board is not built: run `pnpm build`');
}

/** A free TCP port on loopback, picked by the OS. */
export function pickFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const addr = probe.address();
      if (addr && typeof addr === 'object') {
        const { port } = addr;
        probe.close(() => resolvePort(port));
      } else {
        probe.close(() => reject(new Error('could not determine a free port')));
      }
    });
  });
}

/**
 * Resolve once the server on 127.0.0.1:<port> answers HTTP, bounded by `timeoutMs`;
 * `shouldStop` aborts early (the child died before listening). An HTTP answer, not
 * a TCP connect: under WSL a connect to a port nobody listens on can succeed (and
 * then be reset), which would call the board ready before it started.
 */
export function waitForListen(
  port: number,
  timeoutMs: number,
  shouldStop: () => boolean,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolveReady, reject) => {
    const attempt = () => {
      if (shouldStop()) {
        reject(new Error('the board exited before it started listening'));
        return;
      }
      const req = http.request(
        { host: '127.0.0.1', port, method: 'HEAD', path: '/', timeout: 1_000 },
        (res) => {
          res.resume();
          resolveReady();
        },
      );
      req.on('timeout', () => req.destroy());
      req.on('error', () => {
        if (Date.now() >= deadline) {
          reject(new Error('the board did not start listening in time'));
          return;
        }
        setTimeout(attempt, PROBE_INTERVAL_MS).unref();
      });
      req.end();
    };
    attempt();
  });
}

/**
 * The board's env: the few variables node needs, loopback binding, kodi's home, and
 * the address of the kodi server it asks for what each page shows.
 */
export function boardEnv(port: number, kodiHome: string, serverUrl?: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    // Loopback ONLY: Next standalone binds HOSTNAME, 0.0.0.0 by default.
    HOSTNAME: '127.0.0.1',
    HOST: '127.0.0.1',
    PORT: String(port),
    // Where the board finds the project list, to watch each project's HLD folder.
    KODI_HOME: kodiHome,
    ...(serverUrl ? { KODI_SERVER_URL: serverUrl } : {}),
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  if (process.platform === 'win32') {
    if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    if (process.env.APPDATA) env.APPDATA = process.env.APPDATA;
  }
  return env;
}

/** The pages of the board, per project: the tickets and the documents. */
export const BOARD_PAGES = ['tickets', 'documents'] as const;

/** True for the paths the board serves: `/<project>/tickets…`, `/<project>/documents…`, `/_next/…`. */
export function isBoardPath(path: string): boolean {
  return path.startsWith('/_next/') || boardProject(path) !== undefined;
}

/** The project a board path names, or undefined when it is not a page of the board. */
export function boardProject(path: string): string | undefined {
  return new RegExp(`^/([^/]+)/(?:${BOARD_PAGES.join('|')})(?:/|$)`).exec(path)?.[1];
}

/** The board process of one kodi server: started on first use, stopped with it. */
export class Board {
  private child: ChildProcess | null = null;
  private ready: Promise<number> | null = null;

  /** The kodi server that owns this board; set once that server knows its port. */
  serverUrl: string | undefined;

  constructor(private readonly kodiHome: string) {}

  /** The board's port, starting it when it is not running. */
  port(): Promise<number> {
    if (!this.ready) {
      this.ready = this.start().catch((err) => {
        this.ready = null;
        throw err;
      });
    }
    return this.ready;
  }

  private async start(): Promise<number> {
    const server = resolveBoardServer();
    const port = await pickFreePort();
    let exited = false;
    const child = spawn(process.execPath, [server], {
      env: boardEnv(port, this.kodiHome, this.serverUrl),
      // Next's startup banner is noise in the server log; its errors still show.
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    this.child = child;
    child.once('exit', () => {
      exited = true;
      if (this.child === child) {
        this.child = null;
        this.ready = null; // the next request starts it again
      }
    });
    child.once('error', () => {
      exited = true;
    });
    await waitForListen(port, LISTEN_TIMEOUT_MS, () => exited);
    return port;
  }

  /** Forward a request to the board, streaming both ways (server actions, SSE). */
  async forward(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let port: number;
    try {
      port = await this.port();
    } catch (err) {
      res
        .writeHead(503, { 'content-type': 'text/plain; charset=utf-8' })
        .end(`the board could not start: ${err instanceof Error ? err.message : String(err)}\n`);
      return;
    }
    // The Host stays the kodi server's: the board checks it, and its server
    // actions compare it with the browser's Origin.
    const upstream = http.request(
      { host: '127.0.0.1', port, method: req.method, path: req.url, headers: req.headers },
      (answer) => {
        res.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(res);
      },
    );
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
      res.end('the board did not answer\n');
    });
    // The browser went away (a closed tab ends its event stream): end the
    // upstream request too, but never one that already finished.
    res.on('close', () => {
      if (!res.writableFinished) upstream.destroy();
    });
    req.pipe(upstream);
  }

  /** Stop the board, if it runs. */
  stop(): void {
    if (this.child && this.child.exitCode === null) this.child.kill('SIGTERM');
    this.child = null;
    this.ready = null;
  }
}
