import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * Opening a URL in the human's browser, and saying whether it worked, so a caller
 * prints the URL only when no browser opened. argv only, never a shell.
 */

/** True inside WSL, where Linux has no browser and Windows opens it instead. */
function isWsl(): boolean {
  if (process.platform !== 'linux') return false;
  if (process.env.WSL_DISTRO_NAME) return true;
  try {
    return /microsoft/i.test(readFileSync('/proc/version', 'utf-8'));
  } catch {
    return false;
  }
}

/** The opener commands to try for `url`, in order. argv only, no shell. */
export function openerCommands(url: string): string[][] {
  if (process.platform === 'darwin') return [['open', url]];
  if (process.platform === 'win32') return [['cmd', '/c', 'start', '', url]];
  const linux = [['xdg-open', url]];
  if (!isWsl()) return linux;
  // PowerShell takes the URL inside a single-quoted literal: a quote is doubled.
  const ps = `Start-Process '${url.replace(/'/g, "''")}'`;
  return [
    ['wslview', url],
    ...linux,
    ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', ps],
  ];
}

function tryOne(argv: string[], timeoutMs: number): Promise<boolean> {
  return new Promise((done) => {
    let child;
    try {
      child = spawn(argv[0], argv.slice(1), { stdio: 'ignore' });
    } catch {
      done(false);
      return;
    }
    // An opener that is still running after the timeout launched the browser and is
    // waiting on it: that is a success, not a hang.
    const timer = setTimeout(() => done(true), timeoutMs);
    timer.unref();
    child.once('error', () => {
      clearTimeout(timer);
      done(false);
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      done(code === 0);
    });
    child.unref();
  });
}

/**
 * Open `url` in the browser and say whether it worked, trying each opener in turn.
 * `KODI_NO_OPEN` makes it a no-op that reports false, so the caller prints the URL.
 */
export async function tryOpenBrowser(url: string, timeoutMs = 5_000): Promise<boolean> {
  if (process.env.KODI_NO_OPEN) return false;
  for (const argv of openerCommands(url)) {
    if (await tryOne(argv, timeoutMs)) return true;
  }
  return false;
}
