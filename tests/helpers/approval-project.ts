import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gitRepo } from './git-repo.js';

const FOLDER = join('docs', 'hld', '0001-notifications');

/** The text of a document with `status` in its front matter and `body` below it. */
export function documentText(id: string, status: string, body = 'The body.\n'): string {
  return `---\nid: ${id}\nstatus: ${status}\n---\n\n# ${id}\n\n${body}`;
}

/**
 * A git repository holding a kodi project with one HLD folder: an HLD, a PRD and a
 * ticket, each a small file the approval hook can fingerprint.
 */
export function approvalProject() {
  const dir = gitRepo();
  mkdirSync(join(dir, '.claude'), { recursive: true });
  writeFileSync(join(dir, '.claude', 'kodi-dev.yaml'), 'provider: local\n');
  const files: Record<string, string> = {
    'HLD-0001': join(dir, FOLDER, 'hld-0001-notifications.md'),
    'PRD-0001': join(dir, FOLDER, 'prds', 'prd-0001-alerts.md'),
    'TASK-0001': join(dir, FOLDER, 'tickets', 'task-0001-send-alerts.md'),
  };
  for (const [id, path] of Object.entries(files)) {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, documentText(id, id.startsWith('TASK') ? 'Pending' : 'review'));
  }
  const fileOf = (id: string): string => files[id];
  const read = (id: string): string => readFileSync(files[id], 'utf-8');
  const write = (id: string, text: string): void => writeFileSync(files[id], text);
  return { dir, fileOf, read, write };
}
