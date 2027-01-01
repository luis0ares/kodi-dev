import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  approvalStoreDir,
  approvalTarget,
  approvingLabel,
  contentFingerprint,
  newToken,
  stepReach,
  tokenFileName,
  writeToken,
  type ApprovalAction,
} from '../../src/approval.js';
import { loadIndex, mustGet } from '../../src/spec/artifacts.js';
import { hldRoot } from '../../src/spec/store.js';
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
  const read = (id: string): string => readFileSync(files[id], 'utf-8');
  const write = (id: string, text: string): void => writeFileSync(files[id], text);
  return { dir, read, write };
}

/**
 * Plant the approval token the approval hook writes when the human approves `id`:
 * bound to the file and to what the step reaches as they are now and, to deprecate, to
 * `reason`; valid for the window from `now`. Returns its path.
 */
export function grantApproval(
  cwd: string,
  id: string,
  action: ApprovalAction,
  now = new Date(),
  reason?: string,
): string {
  const dir = approvalStoreDir(cwd);
  const file = approvalTarget(cwd, id);
  if (!dir || !file) throw new Error(`cannot grant ${id}: no repository or no file`);
  const index = loadIndex(hldRoot(cwd));
  return writeToken(
    dir,
    newToken({
      id,
      action,
      fingerprint: contentFingerprint(readFileSync(file, 'utf-8')),
      shown: { ...stepReach(index, mustGet(index, id), action), reason },
      answer: approvingLabel(action),
      session_id: 'session',
      tool_use_id: 'tool-use',
      now,
    }),
  );
}

/** Whether a token for `id` and `action` is waiting in the store of `cwd`. */
export function hasApproval(cwd: string, id: string, action: ApprovalAction): boolean {
  const dir = approvalStoreDir(cwd);
  return Boolean(dir) && existsSync(join(dir!, tokenFileName(id, action)));
}
