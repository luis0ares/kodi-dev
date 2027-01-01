import {
  idOf,
  inForce,
  listOf,
  REPLACEABLE,
  statusOf,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';

/** Whether a document still waits for the human's approval. */
export const isWaiting = (a: SpecArtifact): boolean => ['draft', 'review'].includes(statusOf(a));

/** Whether `docs` holds the document `a` is, read from the same files or again. */
export const holds = (docs: SpecArtifact[], a: SpecArtifact): boolean =>
  docs.some((x) => x.id === a.id);

/** Documents of one kind, each once, in order of number. */
const inOrder = (docs: SpecArtifact[]): SpecArtifact[] =>
  docs
    .filter((a, i) => docs.findIndex((x) => x.id === a.id) === i)
    .sort((a, b) => a.number - b.number);

/** The documents of `a`'s kind whose `superseded_by` names it. */
export const namedReplacedBy = (index: SpecIndex, a: SpecArtifact): SpecArtifact[] =>
  index.all.filter((x) => x.id !== a.id && x.kind === a.kind && idOf(x, 'superseded_by') === a.id);

/** The corrections of `a` that `counts` accepts, each followed by its own corrections. */
function correctionsUnder(
  index: SpecIndex,
  a: SpecArtifact,
  counts: (c: SpecArtifact) => boolean,
): SpecArtifact[] {
  const found: SpecArtifact[] = [];
  const walk = (at: SpecArtifact) => {
    for (const id of listOf(at, 'amended_by')) {
      const c = index.get(id);
      if (!c || c.id === a.id || c.kind !== a.kind || holds(found, c) || !counts(c)) continue;
      found.push(c);
      walk(c);
    }
  };
  walk(a);
  return found;
}

/** The corrections in force of a document, each followed by the corrections of that one. */
export const correctionsOf = (index: SpecIndex, a: SpecArtifact): SpecArtifact[] =>
  correctionsUnder(index, a, inForce);

/** What the human's answer on a document would change besides it. */
export interface Reach {
  /** What its approval replaces. */
  replaces: SpecArtifact[];
  /** What its approval corrects. More than one is a conflict no approval accepts. */
  corrects: SpecArtifact[];
  /** The corrections that leave force with what it replaces, or with it. */
  takesAlong: SpecArtifact[];
}

/**
 * What approving a document that waits, or deprecating one in force, would change. A
 * document that an interrupted run of the same step already moved still counts.
 */
export function reachOf(index: SpecIndex, a: SpecArtifact): Reach {
  if (!REPLACEABLE.includes(a.kind)) return { replaces: [], corrects: [], takesAlong: [] };
  if (inForce(a)) {
    const moved = (c: SpecArtifact) => inForce(c) || statusOf(c) === 'deprecated';
    return { replaces: [], corrects: [], takesAlong: inOrder(correctionsUnder(index, a, moved)) };
  }
  if (!isWaiting(a)) return { replaces: [], corrects: [], takesAlong: [] };

  const named = namedReplacedBy(index, a);
  const corrected = (x: SpecArtifact) =>
    named.some((y) => y.id !== x.id && listOf(y, 'amended_by').includes(x.id));
  // `supersedes` gains the corrections taken along only when `a` itself is approved.
  const replaces = inOrder(
    named.filter(
      (x) =>
        inForce(x) ||
        ('supersedes' in a.stored ? listOf(a, 'supersedes').includes(x.id) : !corrected(x)),
    ),
  );
  const moved = (c: SpecArtifact) =>
    inForce(c) || (statusOf(c) === 'superseded' && idOf(c, 'superseded_by') === a.id);
  const takesAlong = inOrder(replaces.flatMap((x) => correctionsUnder(index, x, moved)));
  return { replaces, corrects: correctedBy(index, a, replaces, takesAlong), takesAlong };
}

/**
 * The documents that `a` would correct once approved: the one it names, and the ones
 * corrected by what it replaces, except those that leave force with it.
 */
export function correctedBy(
  index: SpecIndex,
  a: SpecArtifact,
  replaces: SpecArtifact[],
  takesAlong: SpecArtifact[],
): SpecArtifact[] {
  const corrections = [a, ...replaces];
  return inOrder(
    index.all.filter(
      (x) =>
        x.kind === a.kind &&
        inForce(x) &&
        !holds([...replaces, ...takesAlong], x) &&
        corrections.some(
          (c) => idOf(c, 'amends') === x.id || listOf(x, 'amended_by').includes(c.id),
        ),
    ),
  );
}

/**
 * The document at the end of the chain of replacements of a superseded one; undefined
 * when the chain breaks or leads back to itself.
 */
export function finalReplacement(index: SpecIndex, a: SpecArtifact): SpecArtifact | undefined {
  const seen = new Set<string>();
  let at: SpecArtifact | undefined = a;
  while (at && statusOf(at) === 'superseded') {
    if (seen.has(at.id)) return undefined;
    seen.add(at.id);
    at = index.get(idOf(at, 'superseded_by') ?? '');
  }
  return at;
}

export interface LeftForce {
  status: 'superseded' | 'deprecated';
  /** The last replacement, or the one named when the chain of replacements breaks. */
  by?: string;
  /** Whether `by` can be cited in its place. */
  byInForce?: boolean;
  /** Why it was deprecated, when that was recorded. */
  reason?: string;
}

/** How a document left force, for who wants to cite it; undefined when it did not. */
export function leftForce(index: SpecIndex, a: SpecArtifact): LeftForce | undefined {
  const status = statusOf(a);
  if (status === 'deprecated') return { status, reason: idOf(a, 'deprecated_reason') };
  if (status !== 'superseded') return undefined;
  const end = finalReplacement(index, a);
  return {
    status,
    by: end?.id ?? idOf(a, 'superseded_by'),
    byInForce: end !== undefined && inForce(end),
  };
}
