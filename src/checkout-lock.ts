import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadSqlite } from './task-memory.js';

const SQLITE_BUSY = 5;

/**
 * Run `use` while this process alone holds the lock file at `path`; undefined when another
 * holds it. The system frees the lock of a process that dies, so none is ever left taken.
 * The file itself stays, because removing it would let two processes lock two files.
 * With `peek`, nothing is created: no file means that nobody holds the lock.
 */
export function withFileLock<T>(
  path: string,
  use: () => T,
  opts: { peek?: boolean } = {},
): { result: T } | undefined {
  if (opts.peek && !existsSync(path)) return { result: use() };
  mkdirSync(dirname(path), { recursive: true });
  const { DatabaseSync } = loadSqlite();
  const db = new DatabaseSync(path);
  try {
    try {
      db.exec('BEGIN EXCLUSIVE');
    } catch (e) {
      if ((Number((e as { errcode?: unknown }).errcode) & 0xff) === SQLITE_BUSY) return undefined;
      throw e;
    }
    return { result: use() };
  } finally {
    db.close();
  }
}
