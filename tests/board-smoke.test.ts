import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Board } from '../src/board.js';
import { createKodiServer, registerProject } from '../src/server.js';

// The real board (board-dist/, built before the tests) behind a real kodi server:
// the board page, its assets and its live stream go through the server, and the
// board process stops with it. Not mocked: this is the path a browser takes.

let home: string;
let projectDir: string;
let server: http.Server;
let board: Board;
let port: number;

function get(path: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; type?: string; body: string }>((done, fail) => {
    const req = http.get(
      { host: '127.0.0.1', port, path, headers: { host: `127.0.0.1:${port}`, ...headers } },
      (res) => {
        let body = '';
        res.setEncoding('utf-8');
        // A stream never ends: take its first chunk.
        const sse = String(res.headers['content-type']).includes('event-stream');
        res.on('data', (c) => {
          body += c;
          if (sse) {
            req.destroy();
            done({ status: res.statusCode ?? 0, type: res.headers['content-type'], body });
          }
        });
        res.on('end', () =>
          done({ status: res.statusCode ?? 0, type: res.headers['content-type'], body }),
        );
      },
    );
    req.on('error', fail);
  });
}

beforeAll(async () => {
  home = mkdtempSync(join(tmpdir(), 'kodi-home-'));
  process.env.KODI_HOME = home;
  projectDir = mkdtempSync(join(tmpdir(), 'kodi-board-'));
  const root = join(projectDir, 'shop');
  mkdirSync(join(root, '.claude'), { recursive: true });
  writeFileSync(join(root, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
  const folder = join(root, 'docs', 'hld', '0001-checkout');
  mkdirSync(join(folder, 'tickets'), { recursive: true });
  writeFileSync(
    join(folder, 'hld-0001-checkout.md'),
    '---\nid: HLD-0001\nslug: checkout\nname: Checkout\nartifact: hld\ntype: feature\n' +
      'status: approved\nopen_questions: 0\n---\n\n# Checkout\n',
  );
  writeFileSync(
    join(folder, 'tickets', 'task-0001-cart-total.md'),
    '---\nid: TASK-0001\nslug: cart-total\nname: Cart total\nartifact: ticket\ntype: task\n' +
      'status: In progress\nopen_questions: 0\nderived_from: []\nrelated_adrs: []\n' +
      'depends_on: []\n---\n\n# Cart total\n',
  );
  registerProject(root);
  board = new Board(home);
  server = createKodiServer('9.9.9', board);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
}, 30_000);

afterAll(() => {
  server?.close();
  board?.stop();
  delete process.env.KODI_HOME;
  for (const dir of [home, projectDir]) {
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('the board on the kodi server', () => {
  it('serves /<project>/tickets, with its assets', async () => {
    const page = await get('/shop/tickets');
    expect(page.status).toBe(200);
    expect(page.body).toContain('<title>kodi board</title>');
    const asset = /\/_next\/static\/[^"]+\.js/.exec(page.body)?.[0];
    expect(asset).toBeDefined();
    expect((await get(asset!)).status).toBe(200);
  }, 30_000);

  it('draws the tickets the kodi server reads from the HLD folders', async () => {
    const page = await get('/shop/tickets');
    expect(page.body).toContain('TASK-0001');
    expect(page.body).toContain('Cart total');
  }, 30_000);

  it('serves /<project>/documents, with each HLD', async () => {
    const page = await get('/shop/documents');
    expect(page.status).toBe(200);
    expect(page.body).toContain('HLD-0001');
    expect(page.body).toContain('Checkout');
    expect(page.body).toMatch(/1(?:<!-- -->)? ticket/);
  }, 30_000);

  it("streams the project's changes at /<project>/tickets/events", async () => {
    const events = await get('/shop/tickets/events');
    expect(events.status).toBe(200);
    expect(events.type).toContain('text/event-stream');
  }, 30_000);

  it('is 404 for a project kodi does not know', async () => {
    expect((await get('/nobody/tickets')).status).toBe(404);
    expect((await get('/nobody/documents')).status).toBe(404);
  }, 30_000);

  it('stops the board when the server stops', async () => {
    const boardPort = await board.port();
    await new Promise<void>((r) => server.close(() => r()));
    const refused = await new Promise<boolean>((r) => {
      const deadline = Date.now() + 5_000;
      const tryOnce = () => {
        const s = http.get({ host: '127.0.0.1', port: boardPort, path: '/' }, () => {
          s.destroy();
          if (Date.now() > deadline) r(false);
          else setTimeout(tryOnce, 200);
        });
        s.on('error', () => r(true));
      };
      tryOnce();
    });
    expect(refused).toBe(true);
  }, 30_000);
});
