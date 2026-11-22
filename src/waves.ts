import { globToRegExp } from './gate.js';
import type { TicketRef } from './providers/types.js';

/**
 * An autopilot run as sequential waves of parallel tickets. A wave holds tickets that
 * are safe to build at the same time: no dependency path between them, and touch sets
 * that cannot meet. A ticket whose touch set is empty is unknown, so it builds alone.
 * Computing is all this does; the skill executes the waves.
 */
export interface WavePlan {
  /** Every ticket in the run, in dependency order with ties by id. */
  range: string[];
  waves: string[][];
  /** Tickets in the range that cannot run: a dependency outside it is not Done. */
  blocked: Array<{ key: string; by: string[] }>;
}

export interface WaveOptions {
  from: string;
  to: string;
  /** Most tickets one wave holds; at least 1. */
  parallel: number;
  /** Tickets this run already finished; they count as Done and leave the plan. */
  done?: string[];
}

const byId = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/**
 * The run: every open ticket with an id between `from` and `to`, plus every open
 * ticket on a dependency path from `from` to `to`, since ids do not promise order.
 */
export function resolveRange(refs: TicketRef[], from: string, to: string): TicketRef[] {
  const open = refs.filter((t) => t.status !== 'Done');
  const byKey = new Map(open.map((t) => [t.key, t]));
  const dependents = new Map<string, string[]>();
  for (const t of open)
    for (const d of t.dependencies) dependents.set(d, [...(dependents.get(d) ?? []), t.key]);

  const reach = (start: string, next: (k: string) => string[]) => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length) {
      const k = stack.pop()!;
      if (seen.has(k) || !byKey.has(k)) continue;
      seen.add(k);
      stack.push(...next(k));
    }
    return seen;
  };
  const after = reach(from, (k) => dependents.get(k) ?? []);
  const before = reach(to, (k) => byKey.get(k)?.dependencies ?? []);
  const keys = new Set(
    open.filter((t) => byId(t.key, from) >= 0 && byId(t.key, to) <= 0).map((t) => t.key),
  );
  for (const k of after) if (before.has(k)) keys.add(k);
  return [...keys].sort(byId).map((k) => byKey.get(k)!);
}

/** Whether two touch entries can name the same file: equal, nested, or matched by a glob. */
function entriesMeet(a: string, b: string): boolean {
  const clean = (p: string) =>
    p
      .replace(/\s*\(new\)\s*$/, '')
      .replace(/^\.\//, '')
      .replace(/\/+$/, '');
  const [x, y] = [clean(a), clean(b)];
  return (
    x === y ||
    x.startsWith(`${y}/`) ||
    y.startsWith(`${x}/`) ||
    globToRegExp(x).test(y) ||
    globToRegExp(y).test(x)
  );
}

export function touchOverlaps(a: string[], b: string[]): boolean {
  return a.some((x) => b.some((y) => entriesMeet(x, y)));
}

export function planWaves(refs: TicketRef[], opts: WaveOptions): WavePlan {
  const parallel = Math.max(1, Math.floor(opts.parallel));
  const range = resolveRange(refs, opts.from, opts.to);
  const inRange = new Map(range.map((t) => [t.key, t]));
  const visible = new Set(refs.filter((t) => t.status !== 'Done').map((t) => t.key));
  const done = new Set(opts.done ?? []);

  const blocked = range
    .map((t) => ({
      key: t.key,
      by: t.dependencies.filter((d) => visible.has(d) && !inRange.has(d) && !done.has(d)),
    }))
    .filter((b) => b.by.length);
  const stuck = new Set(blocked.map((b) => b.key));

  const remaining = new Set(range.map((t) => t.key).filter((k) => !done.has(k) && !stuck.has(k)));
  const order: string[] = [];
  const waves: string[][] = [];
  for (;;) {
    const ready = [...remaining]
      .filter((k) => inRange.get(k)!.dependencies.every((d) => !visible.has(d) || done.has(d)))
      .sort(byId);
    if (!ready.length) break;
    const wave: TicketRef[] = [];
    for (const k of ready) {
      const t = inRange.get(k)!;
      if (wave.length >= parallel) break;
      if (wave.some((w) => !w.touch.length)) break;
      if (!t.touch.length) {
        if (wave.length) continue;
        wave.push(t);
        break;
      }
      if (wave.some((w) => touchOverlaps(w.touch, t.touch))) continue;
      wave.push(t);
    }
    for (const t of wave) {
      remaining.delete(t.key);
      done.add(t.key);
      order.push(t.key);
    }
    waves.push(wave.map((t) => t.key));
  }
  // A dependency cycle, or a ticket behind a blocked one, never became ready.
  for (const k of [...remaining].sort(byId)) {
    const by = inRange.get(k)!.dependencies.filter((d) => remaining.has(d) || stuck.has(d));
    blocked.push({ key: k, by });
  }
  return { range: [...order, ...blocked.map((b) => b.key)], waves, blocked };
}

export function renderWaves(plan: WavePlan): string {
  const lines = plan.waves.map((w, i) => `wave ${i + 1}: ${w.join(', ')}`);
  for (const b of plan.blocked) lines.push(`blocked: ${b.key} ← ${b.by.join(', ') || '(cycle)'}`);
  return lines.length ? lines.join('\n') : 'Nothing to build in this range.';
}
