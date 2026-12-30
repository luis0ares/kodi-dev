'use client';

// The navigation of the side sheets, kept in the browser's own history. Each sheet is
// a layer with its own query parameter and its own slot in the history entry's state:
// the Documents page has one layer (`?doc=`); the tickets page has two, a ticket sheet
// (`?ticket=`) with a document sheet over it (`&doc=`). Every step is a history entry,
// so the browser's Back and Forward, and the sheets' buttons, walk the same list;
// following a link after going back drops what was ahead, as a browser does. Closing a
// sheet is an entry too, so Back reopens it. A URL that names a sheet opens it on load:
// the page reads the parameters and hands them over as the initial values.

import { useCallback, useEffect, useMemo, useState } from 'react';

export interface SheetHistory {
  /** The item shown, or null when the sheet is closed. */
  current: string | null;
  history: string[];
  at: number;
  canBack: boolean;
  canForward: boolean;
  /** Open an item from the page: a new history that holds only it. */
  open: (id: string) => void;
  /** Follow a link from the item shown. */
  go: (id: string) => void;
  back: () => void;
  forward: () => void;
  /** Go straight to one step of the history. */
  jump: (index: number) => void;
  close: () => void;
}

/** The document sheet's navigation. */
export type ArtifactHistory = SheetHistory;

/** The ticket sheet and the document sheet over it. */
export interface TicketSheetHistory {
  ticket: SheetHistory;
  doc: SheetHistory;
  /** Remove both sheets from the URL and the current entry, without a new entry. */
  drop: () => void;
}

/** One sheet: its query parameter, its slot in the entry's state, the IDs it shows. */
interface Layer {
  param: string;
  key: string;
  pattern: RegExp;
}

/**
 * A sheet's place in its history, as each browser history entry stores it. `marks`
 * holds, per step, the history position of the latest entry that showed that step
 * with no sheet over it, so a step can be reached across the entries of the sheets above.
 */
interface Trail {
  history: string[];
  at: number;
  marks: number[];
}

interface Sheets {
  trails: Trail[];
  /** The history position of the entry shown, counted from the first sheet entry. */
  step: number;
}

type EntryState = Record<string, unknown>;

const STEP_KEY = 'kodiStep';
const DOC: Layer = { param: 'doc', key: 'kodiSheet', pattern: /^(?:HLD|PRD|FDD|ADR)-\d{4}$/ };
const TICKET: Layer = { param: 'ticket', key: 'kodiTicket', pattern: /^TASK-\d{4}$/ };
const DOCUMENTS: readonly Layer[] = [DOC];
const TICKETS: readonly Layer[] = [TICKET, DOC];
const CLOSED: Trail = { history: [], at: -1, marks: [] };

const entryState = (): EntryState => (window.history.state ?? {}) as EntryState;

/** The history position an entry stores; an entry without one is the start. */
function stepOf(state: unknown): number {
  const step = (state as EntryState | null)?.[STEP_KEY];
  return typeof step === 'number' && Number.isFinite(step) ? step : 0;
}

/** The trail of `layer` stored in a history entry's state, or null when it holds none. */
function trailOf(state: unknown, layer: Layer): Trail | null {
  const raw = (state as EntryState | null)?.[layer.key] as Partial<Trail> | undefined;
  if (!raw || !Array.isArray(raw.history) || typeof raw.at !== 'number') return null;
  const history = raw.history.filter(
    (h): h is string => typeof h === 'string' && layer.pattern.test(h),
  );
  const at = Math.min(Math.max(raw.at, -1), history.length - 1);
  const marks =
    Array.isArray(raw.marks) &&
    raw.marks.length === history.length &&
    raw.marks.every((m) => typeof m === 'number')
      ? raw.marks
      : [];
  return { history, at, marks };
}

const shown = (trail: Trail): string | undefined =>
  trail.at >= 0 ? trail.history[trail.at] : undefined;

/** Marks the topmost open sheet's step as shown, with nothing over it, at `step`. */
function settle(trails: Trail[], step: number): Trail[] {
  const top = trails.findLastIndex((t) => t.at >= 0);
  if (top < 0) return trails;
  const trail = trails[top];
  const marks = trail.history.map((_, k) => trail.marks[k] ?? Number.NaN);
  marks[trail.at] = step;
  return trails.map((t, i) => (i === top ? { ...trail, marks } : t));
}

/** The sheets a page load opens: each named item that fits its sheet, over an open one. */
function opening(layers: readonly Layer[], initials: (string | null)[], step: number): Trail[] {
  const trails: Trail[] = [];
  let below = true;
  layers.forEach((layer, i) => {
    const id = initials[i];
    const opens = below && !!id && layer.pattern.test(id);
    trails.push(opens && id ? { history: [id], at: 0, marks: [Number.NaN] } : CLOSED);
    below = opens;
  });
  return settle(trails, step);
}

/** The page's URL with each sheet's parameter set to the item shown, or removed. */
function urlFor(layers: readonly Layer[], trails: Trail[]): string {
  const url = new URL(window.location.href);
  layers.forEach((layer, i) => {
    const id = shown(trails[i]);
    if (id) url.searchParams.set(layer.param, id);
    else url.searchParams.delete(layer.param);
  });
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The entry's state with the sheets in it, keeping what else it holds. */
function record(layers: readonly Layer[], sheets: Sheets): EntryState {
  const state: EntryState = { ...entryState(), [STEP_KEY]: sheets.step };
  layers.forEach((layer, i) => {
    state[layer.key] = sheets.trails[i];
  });
  return state;
}

/**
 * The trail an entry the browser moved to stands for. The entry holds the steps up to
 * its own; the ones ahead of it are still those the sheet knows, as long as the two
 * agree up to there.
 */
function follow(known: Trail, entry: Trail | null): Trail {
  if (!entry) return CLOSED;
  const upTo = entry.history.slice(0, entry.at + 1);
  const agrees = upTo.every((id, i) => known.history[i] === id);
  if (!agrees || known.history.length <= upTo.length) return entry;
  return {
    history: known.history,
    at: entry.at,
    marks: known.history.map(
      (_, k) => (k <= entry.at ? entry.marks[k] : known.marks[k]) ?? Number.NaN,
    ),
  };
}

function useSheets(
  layers: readonly Layer[],
  initial: string | null,
  initialOver: string | null,
): { navs: SheetHistory[]; drop: () => void } {
  const [sheets, setSheets] = useState<Sheets>(() => {
    const step = typeof window === 'undefined' ? 0 : stepOf(window.history.state);
    return { trails: opening(layers, [initial, initialOver], step), step };
  });

  // The entry the page loaded on records the sheets it opened with, so coming back to
  // it reopens them; an item named over a sheet that did not open leaves the URL.
  useEffect(() => {
    const initials = [initial, initialOver];
    const step = stepOf(window.history.state);
    const trails = opening(layers, initials, step);
    if (trails[0].at >= 0 && !trailOf(window.history.state, layers[0])) {
      window.history.replaceState(record(layers, { trails, step }), '');
    }
    const stray = layers.filter((_, i) => i > 0 && initials[i] && trails[i - 1].at < 0);
    if (stray.length > 0) {
      const url = new URL(window.location.href);
      for (const layer of stray) url.searchParams.delete(layer.param);
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [layers, initial, initialOver]);

  // The sheets follow the browser through its history.
  useEffect(() => {
    const onPop = (e: PopStateEvent) =>
      setSheets((known) => ({
        step: stepOf(e.state),
        trails: layers.map((layer, i) => follow(known.trails[i], trailOf(e.state, layer))),
      }));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [layers]);

  const move = useCallback(
    (next: Sheets) => {
      window.history.pushState(record(layers, next), '', urlFor(layers, next.trails));
      setSheets(next);
    },
    [layers],
  );

  const drop = useCallback(() => {
    const trails = layers.map(() => CLOSED);
    const step = stepOf(window.history.state);
    window.history.replaceState(record(layers, { trails, step }), '', urlFor(layers, trails));
    setSheets({ trails, step });
  }, [layers]);

  const navs = useMemo(
    () =>
      layers.map((_, i): SheetHistory => {
        const { trails, step } = sheets;
        const { history, at, marks } = trails[i];
        // A sheet moves only over an open one; a move closes every sheet above it.
        const change = (trail: Trail) => {
          if (i > 0 && trails[i - 1].at < 0) return;
          const next = step + 1;
          const all = trails.map((t, k) => (k < i ? t : k === i ? trail : CLOSED));
          move({ trails: settle(all, next), step: next });
        };
        // Back, Forward and a step of the trail are moves in the browser's history, to
        // the entry that showed that step with no sheet over it.
        const reach = (index: number) => {
          if (at < 0 || index < 0 || index >= history.length || index === at) return;
          const mark = marks[index];
          const delta = Number.isFinite(mark) ? mark - step : index - at;
          if (delta !== 0) window.history.go(delta);
        };
        return {
          current: at >= 0 ? (history[at] ?? null) : null,
          history: at >= 0 ? history : [],
          at,
          canBack: at > 0,
          canForward: at >= 0 && at < history.length - 1,
          open: (id) => change({ history: [id], at: 0, marks: [] }),
          go: (id) => {
            if (history[at] === id) return;
            change({
              history: [...history.slice(0, at + 1), id],
              at: at + 1,
              marks: marks.slice(0, at + 1),
            });
          },
          back: () => reach(at - 1),
          forward: () => reach(at + 1),
          jump: reach,
          close: () => change({ history, at: -1, marks }),
        };
      }),
    [layers, sheets, move],
  );

  return { navs, drop };
}

/** The document sheet of the Documents page, kept in `?doc=`. */
export function useArtifactHistory(initial: string | null = null): ArtifactHistory {
  return useSheets(DOCUMENTS, initial, null).navs[0];
}

/** The ticket sheet (`?ticket=`) and the document sheet over it (`&doc=`). */
export function useTicketSheetHistory(
  initialTicket: string | null = null,
  initialDoc: string | null = null,
): TicketSheetHistory {
  const {
    navs: [ticket, doc],
    drop,
  } = useSheets(TICKETS, initialTicket, initialDoc);
  return { ticket, doc, drop };
}
