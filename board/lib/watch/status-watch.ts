// Server-side live-watch transport (KODI-013 / ADR-0002 §2.5).
//
// A module-level, ref-counted SINGLETON that watches the tickets DIRECTORY for
// `status.yaml` changes and fires subscriber listeners. It signals ONLY that
// "something changed" — it carries NO payload, reads NO file, and imports NO
// ticket/frontmatter reader (SC-1/SC-2). The SSE route re-reads via the server
// action after being poked.
//
// THE LOAD-BEARING RISK (ADR-0001 §2.4 / ADR-0002 §2.5): the CLI commits every
// `status.yaml` write via temp-then-rename — the file is REPLACED, not edited in
// place. A `fs.watch` bound to the status.yaml PATH/inode goes deaf after the
// first CLI move. So we watch the DIRECTORY (non-recursive) and treat `rename`
// (not just `change`) as a trigger. The directory watch is primary; an 'error'
// re-arm with bounded backoff plus a low-frequency mtime poll are the
// belt-and-suspenders fallback so repeated atomic renames can never leave the
// stream permanently deaf.
//
// SECURITY: the event `filename` is UNTRUSTED (SC-3/SC-4) and is NEVER passed to
// resolve/readFile/open or used as a watch target — the watch target is always
// the directory the hub was created for (a project's tickets folder, resolved by
// the server from the kodi project list, or KODI_TICKETS_DIR). The filename is only compared, as
// a string, against the literal 'status.yaml'.

import { watch, type FSWatcher, statSync } from 'node:fs';

/** The file whose (re)creation/replacement inside the dir triggers a refresh. */
const STATUS_FILE = 'status.yaml';

/**
 * Trailing debounce window (ms). A single CLI move fires a burst (temp create,
 * rename, old unlink); one trailing timer coalesces the burst into ONE notify.
 * 300 ms is well inside S-4's "few seconds". Exported so tests can reference it.
 */
export const DEBOUNCE_MS = 300;

/**
 * Bounded backoff for re-arming the directory watch after an 'error'. Starts at
 * the floor and doubles up to the cap — never a tight loop (SC-12/SC-14).
 */
const REARM_MIN_MS = 500;
const REARM_MAX_MS = 10_000;

/**
 * Low-frequency mtime poll interval (ms). Belt-and-suspenders: even if the
 * directory watch silently dies, this catches a `status.yaml` change. Its floor
 * is >= the debounce window so it can never out-run the coalescing.
 */
const POLL_MS = 2_000;

type Listener = () => void;

/**
 * One tickets directory's watch: its subscribers, its directory watcher, its timers.
 * The board serves every kodi project (`/<project>/tickets`), so a hub exists per
 * directory, armed on its first subscriber and torn down on its last.
 */
class Hub {
  readonly listeners = new Set<Listener>();
  private watcher: FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private rearmTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private rearmDelay = REARM_MIN_MS;
  private lastMtimeMs = 0;

  constructor(private readonly dir: string) {}

  /** Schedule the single trailing notify. Coalesces a burst into one fire. */
  private scheduleNotify(): void {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => this.fire(), DEBOUNCE_MS);
    // MUST NOT hold the process open — teardown/idle is driven by the SSE clients.
    this.debounceTimer.unref?.();
  }

  /** Fire: clear the timer, then poke every current subscriber. Carries no data. */
  private fire(): void {
    this.debounceTimer = null;
    // Snapshot so a listener that unsubscribes mid-iteration can't corrupt it.
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
        // A misbehaving subscriber must never crash the watcher (SC-14).
      }
    }
  }

  /**
   * Handle a raw fs.watch event. `filename` may be a Buffer or null on some
   * platforms. Trigger when the normalized name is exactly 'status.yaml', OR when
   * it is null/unknown (treat as "re-check"). The filename is NEVER used as a path.
   */
  private onEvent(rawName: Buffer | string | null): void {
    if (rawName === null || rawName === undefined) {
      this.scheduleNotify();
      return;
    }
    const name = Buffer.isBuffer(rawName) ? rawName.toString('utf8') : rawName;
    if (name === STATUS_FILE) {
      this.scheduleNotify();
    }
  }

  /** Read status.yaml mtime for the poll fallback; missing file → 0 (idle). */
  private readMtimeMs(): number {
    try {
      return statSync(`${this.dir}/${STATUS_FILE}`).mtimeMs;
    } catch {
      return 0;
    }
  }

  /**
   * Belt-and-suspenders poll: if the mtime moved since we last saw it, poke the
   * debounce. Interval floor >= DEBOUNCE_MS so it can't out-race coalescing.
   */
  private startPoll(): void {
    if (this.pollTimer !== null) return;
    this.lastMtimeMs = this.readMtimeMs();
    this.pollTimer = setInterval(() => {
      const m = this.readMtimeMs();
      if (m !== this.lastMtimeMs) {
        this.lastMtimeMs = m;
        this.scheduleNotify();
      }
    }, POLL_MS);
    this.pollTimer.unref?.();
  }

  /** Arm (or re-arm) the directory watch. */
  private armWatch(): void {
    try {
      this.watcher = watch(this.dir, { recursive: false }, (_type, name) => this.onEvent(name));
      // Success → reset backoff so a future error starts from the floor again.
      this.rearmDelay = REARM_MIN_MS;
      this.watcher.on('error', () => {
        // A watch error must never crash the process — tear the watcher down and
        // re-arm with bounded backoff (SC-12/SC-14). The poll keeps covering us
        // in the meantime.
        try {
          this.watcher?.close();
        } catch {
          /* already closed */
        }
        this.watcher = null;
        this.scheduleRearm();
      });
    } catch {
      // Even the initial arm can throw (e.g. dir vanished mid-boot) — fall through
      // to a backoff re-arm rather than propagating.
      this.watcher = null;
      this.scheduleRearm();
    }
  }

  /** Bounded-backoff re-arm timer (no tight loop). */
  private scheduleRearm(): void {
    if (this.rearmTimer !== null || this.listeners.size === 0) return;
    const delay = this.rearmDelay;
    this.rearmDelay = Math.min(this.rearmDelay * 2, REARM_MAX_MS);
    this.rearmTimer = setTimeout(() => {
      this.rearmTimer = null;
      if (this.listeners.size > 0 && this.watcher === null) {
        this.armWatch();
      }
    }, delay);
    this.rearmTimer.unref?.();
  }

  /** Bring the transport up on the first subscriber. */
  start(): void {
    this.armWatch();
    this.startPoll();
  }

  /** Tear the transport down on the last unsubscribe (no leaked handles). */
  stop(): void {
    if (this.watcher !== null) {
      try {
        this.watcher.close();
      } catch {
        /* already closed */
      }
      this.watcher = null;
    }
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.rearmTimer !== null) {
      clearTimeout(this.rearmTimer);
      this.rearmTimer = null;
    }
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.rearmDelay = REARM_MIN_MS;
    this.lastMtimeMs = 0;
  }
}

const hubs = new Map<string, Hub>();

/** Subscribers to a dir that does not exist (yet): registered, never poked (SR-7/SC-5). */
const idle = new Set<Listener>();

/**
 * The tickets directory from the env channel (`KODI_TICKETS_DIR`), for a caller that
 * names none. Never falls back to cwd or a default: absent/empty/whitespace → null.
 */
function envTicketsDir(): string | null {
  const raw = process.env.KODI_TICKETS_DIR;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Subscribe to change signals of `dir` (default: `KODI_TICKETS_DIR`, read now). Arms
 * that directory's watch on its FIRST subscriber and tears it fully down on its LAST
 * unsubscribe (ref-counted per directory). Returns an idempotent unsubscribe fn.
 */
export function subscribe(listener: Listener, dir: string | null = envTicketsDir()): () => void {
  if (dir === null) {
    idle.add(listener);
    return () => {
      idle.delete(listener);
    };
  }
  let hub = hubs.get(dir);
  if (!hub) {
    hub = new Hub(dir);
    hubs.set(dir, hub);
  }
  const isFirst = hub.listeners.size === 0;
  hub.listeners.add(listener);
  if (isFirst) hub.start();
  const owner = hub;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    owner.listeners.delete(listener);
    if (owner.listeners.size === 0) {
      owner.stop();
      if (hubs.get(dir) === owner) hubs.delete(dir);
    }
  };
}

/**
 * Force full teardown regardless of ref-count (tests + server teardown). Drops
 * all subscribers and closes every handle/timer, in every directory.
 */
export function dispose(): void {
  for (const hub of hubs.values()) {
    hub.listeners.clear();
    hub.stop();
  }
  hubs.clear();
  idle.clear();
}
