'use client';

// The navigation of the document sheet, kept in the browser's own history. Every
// document the sheet shows is a history entry with `?doc=<ID>` in the URL, so the
// browser's Back and Forward, and the sheet's buttons, walk the same list; following
// a link after going back drops what was ahead, as a browser does. Closing the sheet
// is an entry too, so Back reopens it. A URL that names a document opens it on load:
// the page reads `?doc=` and hands it over as `initial`.

import { useCallback, useEffect, useState } from 'react';

export interface ArtifactHistory {
  /** The document shown, or null when the sheet is closed. */
  current: string | null;
  history: string[];
  at: number;
  canBack: boolean;
  canForward: boolean;
  /** Open a document from the page: a new history that holds only it. */
  open: (id: string) => void;
  /** Follow a link from the document shown. */
  go: (id: string) => void;
  back: () => void;
  forward: () => void;
  /** Go straight to one step of the history. */
  jump: (index: number) => void;
  close: () => void;
}

/** The sheet's place in its history, as each browser history entry stores it. */
interface Sheet {
  history: string[];
  at: number;
}

const PARAM = 'doc';
const KEY = 'kodiSheet';
const CLOSED: Sheet = { history: [], at: -1 };
const ID_RE = /^(?:HLD|PRD|FDD|ADR)-\d{4}$/;

/** The sheet stored in a history entry's state, or null when it holds none. */
function sheetOf(state: unknown): Sheet | null {
  const raw = (state as Record<string, unknown> | null)?.[KEY] as Partial<Sheet> | undefined;
  if (!raw || !Array.isArray(raw.history) || typeof raw.at !== 'number') return null;
  const history = raw.history.filter((h): h is string => typeof h === 'string' && ID_RE.test(h));
  const at = Math.min(Math.max(raw.at, -1), history.length - 1);
  return { history, at };
}

/** The page's URL with `?doc=` set to the document shown, or removed. */
function urlFor(sheet: Sheet): string {
  const url = new URL(window.location.href);
  const id = sheet.at >= 0 ? sheet.history[sheet.at] : undefined;
  if (id) url.searchParams.set(PARAM, id);
  else url.searchParams.delete(PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Record `sheet` as a new history entry, keeping what else the entry's state holds. */
function push(sheet: Sheet): void {
  window.history.pushState({ ...(window.history.state ?? {}), [KEY]: sheet }, '', urlFor(sheet));
}

export function useArtifactHistory(initial: string | null = null): ArtifactHistory {
  const [sheet, setSheet] = useState<Sheet>(() =>
    initial && ID_RE.test(initial) ? { history: [initial], at: 0 } : CLOSED,
  );
  const { history, at } = sheet;

  // The entry the page loaded on records the sheet it opened with, so coming back to
  // it reopens the same document; then the sheet follows the browser through its history.
  useEffect(() => {
    if (initial && ID_RE.test(initial) && !sheetOf(window.history.state)) {
      const opened = { history: [initial], at: 0 };
      window.history.replaceState({ ...(window.history.state ?? {}), [KEY]: opened }, '');
    }
    const onPop = (e: PopStateEvent) =>
      setSheet((known) => {
        const entry = sheetOf(e.state);
        if (!entry) return CLOSED;
        // An entry holds the steps up to its own; the ones ahead of it are still those
        // the sheet knows, as long as the two agree up to there.
        const upTo = entry.history.slice(0, entry.at + 1);
        const agrees = upTo.every((id, i) => known.history[i] === id);
        return agrees && known.history.length > upTo.length
          ? { history: known.history, at: entry.at }
          : entry;
      });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [initial]);

  const move = useCallback((next: Sheet) => {
    push(next);
    setSheet(next);
  }, []);

  const open = useCallback((id: string) => move({ history: [id], at: 0 }), [move]);
  const go = useCallback(
    (id: string) => {
      if (history[at] === id) return;
      move({ history: [...history.slice(0, at + 1), id], at: at + 1 });
    },
    [history, at, move],
  );
  // Back, Forward and a step of the trail are moves in the browser's history: the
  // entries before and after this one are the sheet's own steps.
  const back = useCallback(() => {
    if (at > 0) window.history.back();
  }, [at]);
  const forward = useCallback(() => {
    if (at < history.length - 1) window.history.forward();
  }, [at, history.length]);
  const jump = useCallback(
    (index: number) => {
      if (index >= 0 && index < history.length && index !== at) window.history.go(index - at);
    },
    [at, history.length],
  );
  const close = useCallback(() => move({ history, at: -1 }), [history, move]);

  return {
    current: at >= 0 ? (history[at] ?? null) : null,
    history: at >= 0 ? history : [],
    at,
    canBack: at > 0,
    canForward: at >= 0 && at < history.length - 1,
    open,
    go,
    back,
    forward,
    jump,
    close,
  };
}
