import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { approvalStoreDir } from './approval.js';
import { Refused } from './spec/lifecycle.js';
import { hldRoot, parseId, resolveId } from './spec/store.js';

/**
 * The memory the agents of one ticket share while they build it: one SQLite file per
 * ticket in the repository's common git dir, which every worktree reaches and no commit
 * holds. Entries are only ever appended; the one change is a doubt becoming critical.
 */
export const ENTRY_TYPES = ['decision', 'contract', 'doubt', 'answer', 'notice'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/** One entry as it is read: what was recorded, and what later entries made of it. */
export interface MemoryEntry {
  number: number;
  type: EntryType;
  author: string;
  text: string;
  /** The piece of work it concerns. */
  about: string | null;
  /** The doubt an answer answers. */
  answers: number | null;
  /** The earlier entry this one takes the place of. */
  replaces: number | null;
  critical: boolean;
  /** When it was recorded, in UTC. */
  recorded_at: string;
  /** A doubt that still waits for its answer. */
  unanswered: boolean;
  /** The answer that holds for a doubt. */
  answered_by: number | null;
  /** The entry that took the place of this one. */
  replaced_by: number | null;
}

export interface NewEntry {
  author: string | undefined;
  type: string;
  text: string;
  about?: string;
  answers?: number;
  replaces?: number;
  critical?: boolean;
}

/** What a listing keeps; filters given together all apply. */
export interface EntryFilter {
  types?: string[];
  authors?: string[];
  about?: string;
  unanswered?: boolean;
  critical?: boolean;
}

/** The shape of the file this kodi writes, kept in its `user_version`. */
const VERSION = 1;
/** How long a command waits for the others before it gives up. */
const BUSY_TIMEOUT_MS = 5000;

const SQLITE_BUSY = 5;
const SQLITE_LOCKED = 6;

const SCHEMA = `
  CREATE TABLE entries (
    number INTEGER PRIMARY KEY,
    type TEXT NOT NULL,
    author TEXT NOT NULL,
    text TEXT NOT NULL,
    about TEXT,
    answers INTEGER REFERENCES entries (number),
    replaces INTEGER UNIQUE REFERENCES entries (number),
    critical INTEGER NOT NULL DEFAULT 0,
    recorded_at TEXT NOT NULL,
    position INTEGER NOT NULL UNIQUE
  );
  CREATE TABLE read_marks (
    author TEXT PRIMARY KEY,
    position INTEGER NOT NULL
  );
  PRAGMA user_version = ${VERSION};
`;

/** An entry with the place of its last change in the order of every change. */
type StoredEntry = MemoryEntry & { position: number };

interface Memory {
  key: string;
  path: string;
}

const PIECE_OF_WORK = /^(?:ST-\d{2,}|FIX-\d{2,}|WHOLE)$/;

function isAuthor(author: string): boolean {
  if (author === 'session' || author === 'judge') return true;
  return author.startsWith('engineer:') && PIECE_OF_WORK.test(author.slice('engineer:'.length));
}

function checkAuthor(author: string | undefined, option: string): string {
  if (author !== undefined && isAuthor(author)) return author;
  throw new Refused(`${option} must be session, judge or engineer:<ref>`);
}

function checkType(type: string): EntryType {
  if ((ENTRY_TYPES as readonly string[]).includes(type)) return type as EntryType;
  throw new Refused(`"${type}" is not an entry type: ${ENTRY_TYPES.join(', ')}`);
}

function checkAbout(about: string): string {
  if (PIECE_OF_WORK.test(about)) return about;
  throw new Refused('--about must be ST-NN, FIX-NN or WHOLE');
}

const withArticle = (type: EntryType) => `${type === 'answer' ? 'an' : 'a'} ${type}`;

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** The canonical key of a ticket; undefined for anything else, which never becomes a file name. */
function ticketKey(ref: string): string | undefined {
  const parsed = parseId(ref);
  return parsed?.kind === 'ticket' ? parsed.id : undefined;
}

/** The folder of the task memories of the repository `root` is in; undefined outside one. */
export function taskMemoryDir(root: string): string | undefined {
  const approvals = approvalStoreDir(root);
  return approvals && join(dirname(approvals), 'kodi', 'task-memory');
}

const memoryFile = (dir: string, key: string) => join(dir, `${key.toLowerCase()}.sqlite`);

/** Where the memory of an existing ticket is, whether it was created yet or not. */
function memoryOf(root: string, ref: string): Memory {
  const dir = taskMemoryDir(root);
  if (!dir) {
    throw new Refused(`${root} is not a git repository: task memory is kept in its git directory`);
  }
  const key = ticketKey(ref);
  if (!key || !resolveId(hldRoot(root), key)) throw new Refused(`ticket ${ref} not found`);
  return { key, path: memoryFile(dir, key) };
}

/** Node's SQLite, loaded without the notice some versions print that it is experimental. */
export function loadSqlite(): typeof import('node:sqlite') {
  const emitWarning = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (rest[0] === 'ExperimentalWarning') return;
    Reflect.apply(emitWarning, process, [warning, ...rest]);
  }) as typeof process.emitWarning;
  try {
    return process.getBuiltinModule('node:sqlite');
  } finally {
    process.emitWarning = emitWarning;
  }
}

/**
 * Run `use` on a memory in one transaction, closed whatever happens; a refusal leaves the
 * file as it was. `read` takes no write lock. Only `create` makes a missing memory:
 * otherwise the result is undefined.
 */
function withMemory<T>(memory: Memory, mode: 'create', use: (db: DatabaseSync) => T): T;
function withMemory<T>(
  memory: Memory,
  mode: 'read' | 'write',
  use: (db: DatabaseSync) => T,
): T | undefined;
function withMemory<T>(
  { key, path }: Memory,
  mode: 'read' | 'write' | 'create',
  use: (db: DatabaseSync) => T,
): T | undefined {
  if (mode !== 'create' && !existsSync(path)) return undefined;
  let db: DatabaseSync | undefined;
  try {
    if (mode === 'create') mkdirSync(dirname(path), { recursive: true });
    const { DatabaseSync } = loadSqlite();
    db = new DatabaseSync(path);
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    db.exec(mode === 'read' ? 'BEGIN' : 'BEGIN IMMEDIATE');
    const version = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (version > VERSION) {
      throw new Refused(`the memory of ${key} was written by a newer kodi: run kodi update`);
    }
    if (version === 0) {
      // Another process is creating it, and has not committed yet.
      if (mode === 'read') return undefined;
      db.exec(SCHEMA);
    }
    const result = use(db);
    db.exec('COMMIT');
    return result;
  } catch (e) {
    if (e instanceof Refused) throw e;
    const code = Number((e as { errcode?: unknown }).errcode) & 0xff;
    if (code === SQLITE_BUSY || code === SQLITE_LOCKED) {
      throw new Refused(`the memory of ${key} is busy: try again`);
    }
    throw new Refused(`cannot read the memory of ${key} at ${path}: ${reasonOf(e)}`);
  } finally {
    db?.close();
  }
}

/** Every entry in the order it was recorded, with what the later ones made of it. */
function readEntries(db: DatabaseSync): StoredEntry[] {
  const entries = db
    .prepare('SELECT * FROM entries ORDER BY number')
    .all()
    .map((row) => ({
      ...(row as unknown as StoredEntry),
      critical: row.critical === 1,
      unanswered: row.type === 'doubt',
      answered_by: null as number | null,
      replaced_by: null as number | null,
    }));
  const byNumber = new Map(entries.map((e) => [e.number, e]));
  for (const e of entries) {
    const doubt = e.answers === null ? undefined : byNumber.get(e.answers);
    // Only the session's answer, the human's ruling, settles a critical doubt.
    if (doubt && (!doubt.critical || e.author === 'session')) {
      doubt.unanswered = false;
      doubt.answered_by = e.number;
    }
    const replaced = e.replaces === null ? undefined : byNumber.get(e.replaces);
    if (replaced) replaced.replaced_by = e.number;
  }
  return entries;
}

const shown = ({ position: _position, ...entry }: StoredEntry): MemoryEntry => entry;

const lastPosition = (entries: StoredEntry[]) => Math.max(0, ...entries.map((e) => e.position));

/** What an entry needs by itself, before the memory is read. */
function checkEntry(entry: NewEntry): { author: string; type: EntryType; about?: string } {
  const author = checkAuthor(entry.author, '--as');
  const type = checkType(entry.type);
  const misfit = [
    ['critical', entry.critical && type !== 'doubt'],
    ['answers', entry.answers !== undefined && type !== 'answer'],
    ['replaces', entry.replaces !== undefined && type !== 'contract' && type !== 'decision'],
  ].find(([, wrong]) => wrong);
  if (misfit) throw new Refused(`--${misfit[0]} does not apply to ${withArticle(type)}`);
  const about = entry.about === undefined ? undefined : checkAbout(entry.about);
  if (!entry.text.trim()) throw new Refused('an entry needs its text');
  if (type === 'answer' && entry.answers === undefined) {
    throw new Refused('an answer needs --answers <number>');
  }
  return { author, type, about };
}

/** What an entry needs of the entries it names. */
function checkLinks(entries: StoredEntry[], key: string, entry: NewEntry): void {
  const { answers, replaces } = entry;
  if (answers !== undefined) {
    const doubt = entries.find((e) => e.number === answers);
    if (doubt?.type !== 'doubt') throw new Refused(`#${answers} is not a doubt of ${key}`);
    if (doubt.critical && entry.author !== 'session') {
      throw new Refused(
        `#${answers} is critical: only the human's ruling answers it, recorded by the session`,
      );
    }
  }
  if (replaces !== undefined) {
    const earlier = entries.find((e) => e.number === replaces);
    if (!earlier) throw new Refused(`#${replaces} is not an entry of ${key}`);
    if (earlier.type !== entry.type) {
      throw new Refused(`#${replaces} cannot be replaced: it is ${withArticle(earlier.type)}`);
    }
    if (earlier.replaced_by !== null) {
      throw new Refused(`#${replaces} was already replaced by #${earlier.replaced_by}`);
    }
  }
}

/** Append an entry to the memory of a ticket, creating the memory with the first one. */
export function addEntry(root: string, ref: string, entry: NewEntry): MemoryEntry {
  const memory = memoryOf(root, ref);
  const { author, type, about } = checkEntry(entry);
  // With no memory yet there is nothing to name, and a refusal must not create one.
  if (!existsSync(memory.path)) checkLinks([], memory.key, entry);
  return withMemory(memory, 'create', (db) => {
    const entries = readEntries(db);
    checkLinks(entries, memory.key, entry);
    const number = entries.length + 1;
    db.prepare(
      `INSERT INTO entries
         (number, type, author, text, about, answers, replaces, critical, recorded_at, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      number,
      type,
      author,
      entry.text.trimEnd(),
      about ?? null,
      entry.answers ?? null,
      entry.replaces ?? null,
      entry.critical ? 1 : 0,
      new Date().toISOString(),
      lastPosition(entries) + 1,
    );
    return shown(readEntries(db)[number - 1]);
  });
}

/** Mark a recorded doubt as critical, for good; one that already is stays as it is. */
export function escalateDoubt(
  root: string,
  ref: string,
  number: number,
  author: string | undefined,
): MemoryEntry {
  const memory = memoryOf(root, ref);
  checkAuthor(author, '--as');
  const escalated = withMemory(memory, 'write', (db) => {
    const entries = readEntries(db);
    const doubt = entries.find((e) => e.number === number);
    if (doubt?.type !== 'doubt') return undefined;
    if (!doubt.critical) {
      db.prepare('UPDATE entries SET critical = 1, position = ? WHERE number = ?').run(
        lastPosition(entries) + 1,
        number,
      );
    }
    return shown(readEntries(db)[number - 1]);
  });
  if (!escalated) throw new Refused(`#${number} is not a doubt of ${memory.key}`);
  return escalated;
}

/** The test a filter puts an entry to, once its values are known to be valid. */
function matcher(filter: EntryFilter): (e: MemoryEntry) => boolean {
  const types = (filter.types ?? []).map(checkType);
  const authors = (filter.authors ?? []).map((a) => checkAuthor(a, '--author'));
  const about = filter.about === undefined ? undefined : checkAbout(filter.about);
  return (e) =>
    (!types.length || types.includes(e.type)) &&
    (!authors.length || authors.includes(e.author)) &&
    (about === undefined || e.about === about) &&
    (!filter.unanswered || e.unanswered) &&
    (!filter.critical || e.critical);
}

/** The entries of a ticket that pass the filter, in the order they were recorded. */
export function listEntries(root: string, ref: string, filter: EntryFilter = {}): MemoryEntry[] {
  const memory = memoryOf(root, ref);
  const matches = matcher(filter);
  return withMemory(memory, 'read', readEntries)?.filter(matches).map(shown) ?? [];
}

/**
 * The entries recorded or escalated since `author` last read this way, and move its mark.
 * The mark stops before the first new entry the filter hides, so that none is ever
 * skipped: what was shown after it is shown again next time.
 */
export function listNewEntries(
  root: string,
  ref: string,
  author: string | undefined,
  filter: EntryFilter = {},
): MemoryEntry[] {
  const memory = memoryOf(root, ref);
  const reader = checkAuthor(author, '--as');
  const matches = matcher(filter);
  const read = withMemory(memory, 'write', (db) => {
    const mark = db.prepare('SELECT position FROM read_marks WHERE author = ?').get(reader);
    const entries = readEntries(db);
    const fresh = entries.filter((e) => e.position > Number(mark?.position ?? 0));
    const hidden = fresh.filter((e) => !matches(e)).map((e) => e.position);
    db.prepare(
      `INSERT INTO read_marks (author, position) VALUES (?, ?)
       ON CONFLICT (author) DO UPDATE SET position = excluded.position`,
    ).run(reader, hidden.length ? Math.min(...hidden) - 1 : lastPosition(entries));
    return fresh.filter(matches).map(shown);
  });
  return read ?? [];
}

/** The key of every ticket that has a memory in the repository `root` is in, in order. */
export function ticketsWithMemory(root: string): string[] {
  const dir = taskMemoryDir(root);
  if (!dir || !existsSync(dir)) return [];
  return readdirSync(dir)
    .flatMap((name) => /^(task-\d{4})\.sqlite$/.exec(name)?.[1].toUpperCase() ?? [])
    .sort();
}

/**
 * Delete the memory of a ticket with the side files SQLite may have left. Returns whether
 * there was one; the ticket itself is not looked up. Throws {@link Refused} with the
 * reason when a file cannot be deleted.
 */
export function deleteTaskMemory(root: string, ref: string): boolean {
  const key = ticketKey(ref);
  const dir = taskMemoryDir(root);
  if (!key || !dir) return false;
  const path = memoryFile(dir, key);
  const existed = existsSync(path);
  try {
    // The memory goes last: while it is there, a failed deletion can be found and retried.
    for (const suffix of ['-journal', '-wal', '-shm', '']) rmSync(path + suffix, { force: true });
  } catch (e) {
    throw new Refused(`the memory of ${key} could not be deleted: ${reasonOf(e)}`);
  }
  return existed;
}
