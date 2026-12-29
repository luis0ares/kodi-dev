// Fixtures the node-side board tests share: a kodi home with registered projects.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A fresh kodi home (`KODI_HOME`); returns its path. */
export function makeHome(): string {
  const home = mkdtempSync(join(tmpdir(), 'kodi-home-'));
  process.env.KODI_HOME = home;
  return home;
}

/** Register a project in `home`; `hld` is its `paths.hld`, when it sets one. */
export function registerProject(home: string, slug: string, hld?: string): string {
  const root = mkdtempSync(join(tmpdir(), `kodi-board-${slug}-`));
  if (hld) {
    mkdirSync(join(root, '.claude'), { recursive: true });
    writeFileSync(
      join(root, '.claude', 'kodi-dev.yaml'),
      `provider: local\npaths:\n  hld: ${hld}\n`,
    );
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

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitUntil(pred: () => boolean, timeoutMs = 3000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return true;
    await delay(20);
  }
  return pred();
}
