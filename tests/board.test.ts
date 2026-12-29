import http from 'node:http';
import { describe, expect, it } from 'vitest';
import { openerCommands } from '../src/browser.js';
import {
  boardEnv,
  boardProject,
  isBoardPath,
  pickFreePort,
  resolveBoardServer,
  waitForListen,
} from '../src/board.js';

describe('the board behind the kodi server', () => {
  it('is found package-relative, in board-dist/', () => {
    expect(resolveBoardServer()).toMatch(/board-dist[\\/]server\.js$/);
  });

  it('takes the pages of a project and its own /_next/… assets, nothing else', () => {
    expect(isBoardPath('/my-app/documents')).toBe(true);
    expect(isBoardPath('/my-app/documents/')).toBe(true);
    expect(isBoardPath('/my-app/documentsx')).toBe(false);
    expect(isBoardPath('/__kodi/projects/my-app/board.json')).toBe(false);
    expect(boardProject('/my-app/documents')).toBe('my-app');
    expect(boardProject('/my-app/tickets/events')).toBe('my-app');
    expect(boardProject('/_next/static/a.js')).toBeUndefined();
    expect(isBoardPath('/my-app/tickets')).toBe(true);
    expect(isBoardPath('/my-app/tickets/')).toBe(true);
    expect(isBoardPath('/my-app/tickets/events')).toBe(true);
    expect(isBoardPath('/_next/static/chunks/a.js')).toBe(true);
    expect(isBoardPath('/my-app/ticketsx')).toBe(false);
    expect(isBoardPath('/my-app/artifacts')).toBe(false);
    expect(isBoardPath('/')).toBe(false);
  });

  it('runs on loopback with an allowlisted env: no secret reaches it', () => {
    process.env.GH_TOKEN = 'secret';
    const env = boardEnv(4321, '/home/a/.kodi');
    delete process.env.GH_TOKEN;
    expect(env).toMatchObject({ HOSTNAME: '127.0.0.1', PORT: '4321', KODI_HOME: '/home/a/.kodi' });
    expect(env.GH_TOKEN).toBeUndefined();
    // the address of the kodi server it asks for its data, once that server has one
    expect(boardEnv(4321, '/home/a/.kodi', 'http://127.0.0.1:41000').KODI_SERVER_URL).toBe(
      'http://127.0.0.1:41000',
    );
    expect(Object.keys(env).sort()).toEqual(
      [
        'HOME',
        'HOST',
        'HOSTNAME',
        'KODI_HOME',
        'NEXT_TELEMETRY_DISABLED',
        'NODE_ENV',
        'PATH',
        'PORT',
      ]
        .concat(process.platform === 'win32' ? ['APPDATA', 'SystemRoot'] : [])
        .sort(),
    );
  });

  it('starts on a free port, and waits for it to answer HTTP', async () => {
    const port = await pickFreePort();
    const server = http.createServer((_q, r) => r.end());
    setTimeout(() => server.listen(port, '127.0.0.1'), 300);
    await waitForListen(port, 5_000, () => false);
    server.close();
    await expect(waitForListen(port, 5_000, () => true)).rejects.toThrow(/exited/);
  });
});

describe('openerCommands', () => {
  it('hands the URL to the platform opener as one argument', () => {
    const url = 'http://127.0.0.1:41000/a b';
    const cmds = openerCommands(url);
    expect(cmds.length).toBeGreaterThan(0);
    for (const argv of cmds)
      expect(argv.some((a) => a === url || a.includes(`'${url}'`))).toBe(true);
  });
});
