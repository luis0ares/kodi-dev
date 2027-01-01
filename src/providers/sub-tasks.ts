import type { SubTaskRef, SubTaskState } from './types.js';

/** What a row of the Sub Tasks table says about its place in the order of the work. */
interface DependentRow {
  id?: string;
  /** Absent in a table that has no "Depends on" column. */
  dependsOn?: string[];
}

/** A sub task that cannot start yet, and each one it waits on. */
export interface WaitingSubTask extends SubTaskRef {
  waitingOn: Array<{ id: string; status: SubTaskState | 'unknown' }>;
}

export interface SubTaskReadiness {
  ready: SubTaskRef[];
  waiting: WaitingSubTask[];
}

/** The sub task ID a reference names, in any case and padded or not: `st-2` is `ST-02`. */
export function subTaskId(ref: string): string {
  return ref
    .trim()
    .toUpperCase()
    .replace(/^ST-?0*(\d+)$/, (_, n: string) => `ST-${n.padStart(2, '0')}`);
}

/**
 * What each row depends on, in the order of the rows. A row of a table without the
 * "Depends on" column depends on the row before it.
 */
export function dependenciesOf(rows: DependentRow[]): string[][] {
  return rows.map((row, i) => {
    if (row.dependsOn) return row.dependsOn;
    const previous = rows[i - 1]?.id;
    return previous ? [previous] : [];
  });
}

/** The first cycle the rows declare, from a sub task back to itself. */
function findCycle(rows: DependentRow[]): string[] | undefined {
  const edges = new Map(rows.map((r) => [r.id ?? '', r.dependsOn ?? []]));
  const clear = new Set<string>();
  const walk = (at: string, path: string[]): string[] | undefined => {
    const seenAt = path.indexOf(at);
    if (seenAt !== -1) return [...path.slice(seenAt), at];
    if (clear.has(at)) return undefined;
    for (const next of edges.get(at) ?? []) {
      const cycle = walk(next, [...path, at]);
      if (cycle) return cycle;
    }
    clear.add(at);
    return undefined;
  };
  for (const id of edges.keys()) {
    const cycle = walk(id, []);
    if (cycle) return cycle;
  }
  return undefined;
}

/** What is wrong with the dependencies the rows declare, one line each. */
export function dependencyIssues(rows: DependentRow[]): string[] {
  const ids = new Set(rows.map((r) => r.id));
  const issues = rows.flatMap((r) =>
    (r.dependsOn ?? [])
      .filter((dep) => dep && !ids.has(dep))
      .map((dep) => `${r.id} depends on ${dep}, which is not a sub task of this ticket`),
  );
  const cycle = findCycle(rows);
  if (cycle) issues.push(`sub tasks depend on each other in a cycle: ${cycle.join(' → ')}`);
  return issues;
}

/** Done, or promoted to a ticket of its own. */
export const isSettled = (state: SubTaskState): boolean =>
  typeof state === 'object' || state === 'done';

/** The dependencies of `subTask` that are not settled; one the ticket lacks is unknown. */
export function unsettledDependencies(
  subTask: SubTaskRef,
  all: SubTaskRef[],
): WaitingSubTask['waitingOn'] {
  return subTask.dependsOn
    .map((id) => ({ id, status: all.find((s) => s.id === id)?.status ?? ('unknown' as const) }))
    .filter((d) => d.status === 'unknown' || !isSettled(d.status));
}

/** Which `todo` sub tasks can start, and what each of the others waits on. */
export function subTaskReadiness(subTasks: SubTaskRef[]): SubTaskReadiness {
  const out: SubTaskReadiness = { ready: [], waiting: [] };
  for (const subTask of subTasks) {
    if (subTask.status !== 'todo') continue;
    const waitingOn = unsettledDependencies(subTask, subTasks);
    if (waitingOn.length) out.waiting.push({ ...subTask, waitingOn });
    else out.ready.push(subTask);
  }
  return out;
}
