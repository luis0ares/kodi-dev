import { randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** Write `content` to a temporary file beside `path`; returns the temporary path. */
function stage(path: string, content: string | Buffer): string {
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.${basename(path)}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    writeFileSync(tmp, content, { encoding: 'utf-8', flag: 'wx' });
  } catch (err) {
    discard(tmp);
    throw err;
  }
  return tmp;
}

/** Remove a temporary file, best effort: the failure that led here is the one to surface. */
function discard(tmp: string): void {
  try {
    if (existsSync(tmp)) unlinkSync(tmp);
  } catch {
    // nothing more to do
  }
}

/**
 * Write a file whole or not at all: the content goes to a temporary file beside the
 * target, which is then renamed over it. With `create`, an existing target is an
 * error and is left untouched.
 */
export function writeFileAtomic(
  path: string,
  content: string | Buffer,
  opts: { create?: boolean } = {},
) {
  if (opts.create && existsSync(path)) throw new Error(`${path} already exists`);
  replaceFile(path, content, renameSync);
}

type Rename = (from: string, to: string) => void;

function replaceFile(path: string, content: string | Buffer, rename: Rename): void {
  const tmp = stage(path, content);
  try {
    rename(tmp, path);
  } catch (err) {
    discard(tmp);
    throw err;
  }
}

/** A group of files that could not be written whole. */
export class GroupWriteError extends Error {
  constructor(
    /** The file whose write failed. */
    readonly path: string,
    readonly reason: string,
    /** The files that could not be put back as they were; empty when all were. */
    readonly unrestored: string[],
  ) {
    super(`could not write ${path} (${reason})`);
  }
}

export interface GroupDeps {
  rename?: Rename;
}

/**
 * Write several existing files as one: every content is first written beside its
 * target, then each is renamed into place in the order given. When one fails, the
 * files already replaced get their previous content back.
 */
export function writeFilesTogether(
  files: Array<{ path: string; content: string }>,
  deps: GroupDeps = {},
): void {
  const rename = deps.rename ?? renameSync;
  const reasonOf = (err: unknown) => (err instanceof Error ? err.message : String(err));
  const staged: Array<{ path: string; tmp: string; previous: Buffer }> = [];
  for (const { path, content } of files) {
    try {
      const previous = readFileSync(path);
      staged.push({ path, tmp: stage(path, content), previous });
    } catch (err) {
      for (const s of staged) discard(s.tmp);
      throw new GroupWriteError(path, reasonOf(err), []);
    }
  }
  staged.forEach(({ path, tmp }, i) => {
    try {
      rename(tmp, path);
    } catch (err) {
      for (const s of staged.slice(i)) discard(s.tmp);
      const unrestored: string[] = [];
      for (const done of staged.slice(0, i).reverse()) {
        try {
          replaceFile(done.path, done.previous, rename);
        } catch {
          unrestored.push(done.path);
        }
      }
      throw new GroupWriteError(path, reasonOf(err), unrestored);
    }
  });
}
