import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/**
 * Write a file whole or not at all: the content goes to a temporary file beside the
 * target, which is then renamed over it. With `create`, an existing target is an
 * error and is left untouched.
 */
export function writeFileAtomic(path: string, content: string, opts: { create?: boolean } = {}) {
  if (opts.create && existsSync(path)) throw new Error(`${path} already exists`);
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.${basename(path)}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    writeFileSync(tmp, content, { encoding: 'utf-8', flag: 'wx' });
    renameSync(tmp, path);
  } catch (err) {
    try {
      if (existsSync(tmp)) unlinkSync(tmp);
    } catch {
      // best-effort cleanup; surface the original failure
    }
    throw err;
  }
}
