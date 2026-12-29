// Server-side live-watch transport.
//
// A module-level, ref-counted watch of one directory tree: a project's HLD folder,
// where its documents and tickets live. It signals ONLY that "something changed" — it
// carries no payload and reads no file. The page re-reads through a server action
// after being poked.
//
// The CLI writes every file by temp-then-rename, so a file is REPLACED, not edited in
// place, and new HLD folders appear over time. The watch is therefore on the tree
// (recursive), and any event in it is a trigger. An 'error' re-arm with bounded
// backoff plus a low-frequency poll of the tree's fingerprint are the fallback, so a
// platform without recursive watches, or a watch that dies, still refreshes the page.
//
// SECURITY: the event `filename` is untrusted and is never used as a path. The watch
// target is always the directory the hub was created for, which the server resolved
// from the kodi project list.

import { readdirSync, statSync, watch, type FSWatcher } from 'node:fs';
import { join } from 'node:path';

/**
 * Trailing debounce window (ms). One CLI write fires a burst (temp create, rename);
 * one trailing timer coalesces the burst into ONE notify. Exported for tests.
 */
export const DEBOUNCE_MS = 300;

/** Bounded backoff for re-arming the watch after an 'error': never a tight loop. */
const REARM_MIN_MS = 500;
const REARM_MAX_MS = 10_000;

/** How often the fallback poll looks at the tree. At least the debounce window. */
export const POLL_MS = 2_000;

/** How deep the poll walks: `<hld>/<folder>/<kind>/<file>` is three levels. */
const POLL_DEPTH = 4;

type Listener = () => void;

/**
 * A cheap summary of a tree: how many entries it has and the newest change among
 * them. A file created, replaced, renamed or removed moves it. A tree that cannot be
 * read is the empty summary.
 */
export function fingerprint(dir: string, depth = POLL_DEPTH): string {
  let count = 0;
  let newest = 0;
  const walk = (at: string, left: number) => {
    let names: string[];
    try {
      names = readdirSync(at);
    } catch {
      return;
    }
    for (const name of names) {
      const path = join(at, name);
      try {
        const stat = statSync(path);
        count++;
        if (stat.mtimeMs > newest) newest = stat.mtimeMs;
        if (stat.isDirectory() && left > 1) walk(path, left - 1);
      } catch {
        /* gone between listing and stat */
      }
    }
  };
  walk(dir, depth);
  return `${count}:${newest}`;
}

/** One tree's watch: its subscribers, its watcher, its timers. */
class Hub {
  readonly listeners = new Set<Listener>();
  private watcher: FSWatcher | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private rearmTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private rearmDelay = REARM_MIN_MS;
  private lastSeen = '';

  constructor(private readonly dir: string) {}

  /** Schedule the single trailing notify. Coalesces a burst into one fire. */
  private scheduleNotify(): void {
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => this.fire(), DEBOUNCE_MS);
    // Must not hold the process open: teardown is driven by the SSE clients.
    this.debounceTimer.unref?.();
  }

  /** Poke every current subscriber. Carries no data. */
  private fire(): void {
    this.debounceTimer = null;
    this.lastSeen = fingerprint(this.dir);
    // Snapshot so a listener that unsubscribes mid-iteration cannot corrupt it.
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
        // A misbehaving subscriber must never crash the watcher.
      }
    }
  }

  /** The fallback: poke when the tree's fingerprint moved since it was last seen. */
  private startPoll(): void {
    if (this.pollTimer !== null) return;
    this.lastSeen = fingerprint(this.dir);
    this.pollTimer = setInterval(() => {
      if (fingerprint(this.dir) !== this.lastSeen) this.scheduleNotify();
    }, POLL_MS);
    this.pollTimer.unref?.();
  }

  /** Arm (or re-arm) the watch on the tree. */
  private armWatch(): void {
    try {
      this.watcher = watch(this.dir, { recursive: true }, () => this.scheduleNotify());
      this.rearmDelay = REARM_MIN_MS;
      this.watcher.on('error', () => {
        // A watch error must never crash the process: close it and re-arm with
        // bounded backoff. The poll covers the gap.
        try {
          this.watcher?.close();
        } catch {
          /* already closed */
        }
        this.watcher = null;
        this.scheduleRearm();
      });
    } catch {
      // The folder may not exist yet, or recursive watches may be unsupported.
      this.watcher = null;
      this.scheduleRearm();
    }
  }

  private scheduleRearm(): void {
    if (this.rearmTimer !== null || this.listeners.size === 0) return;
    const delay = this.rearmDelay;
    this.rearmDelay = Math.min(this.rearmDelay * 2, REARM_MAX_MS);
    this.rearmTimer = setTimeout(() => {
      this.rearmTimer = null;
      if (this.listeners.size > 0 && this.watcher === null) this.armWatch();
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
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    if (this.rearmTimer !== null) clearTimeout(this.rearmTimer);
    if (this.pollTimer !== null) clearInterval(this.pollTimer);
    this.debounceTimer = null;
    this.rearmTimer = null;
    this.pollTimer = null;
    this.rearmDelay = REARM_MIN_MS;
    this.lastSeen = '';
  }
}

const hubs = new Map<string, Hub>();

/**
 * Subscribe to change signals of the tree at `dir`. Arms that tree's watch on its
 * FIRST subscriber and tears it fully down on its LAST unsubscribe (ref-counted per
 * directory). Returns an idempotent unsubscribe fn.
 */
export function subscribe(listener: Listener, dir: string): () => void {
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
 * Force full teardown regardless of ref-count (tests + server teardown). Drops all
 * subscribers and closes every handle and timer, in every directory.
 */
export function dispose(): void {
  for (const hub of hubs.values()) {
    hub.listeners.clear();
    hub.stop();
  }
  hubs.clear();
}
