import { renderSection } from '../templates/render.js';
import {
  defOf,
  listOf,
  nameOf,
  parseOf,
  typeOf,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';
import { writeFileAtomic } from './files.js';
import { replaceSectionTable } from './sections.js';
import type { SpecKind } from './store.js';

const KIND_ORDER: SpecKind[] = ['hld', 'prd', 'fdd', 'adr', 'ticket'];

function byKindThenNumber(a: SpecArtifact, b: SpecArtifact): number {
  return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.number - b.number;
}

/**
 * The PRDs, FDDs and ADRs that derive from `hld`, directly or through another
 * artifact: whatever names it in `derived_from`, then whatever names those.
 */
export function chainOf(index: SpecIndex, hld: SpecArtifact): SpecArtifact[] {
  return derivedFrom(index, [hld]);
}

/** The PRDs, FDDs and ADRs that derive from any of `sources`, directly or not; no source is in it. */
export function derivedFrom(index: SpecIndex, sources: SpecArtifact[]): SpecArtifact[] {
  const documents = index.all.filter((a) => a.kind !== 'ticket' && a.kind !== 'hld');
  const seen = new Set<string>(sources.map((a) => a.id));
  const chain: SpecArtifact[] = [];
  let frontier = [...seen];
  while (frontier.length) {
    const next: string[] = [];
    for (const doc of documents) {
      if (seen.has(doc.id)) continue;
      if (!listOf(doc, 'derived_from').some((id) => frontier.includes(id))) continue;
      seen.add(doc.id);
      chain.push(doc);
      next.push(doc.id);
    }
    frontier = next;
  }
  return chain.sort(byKindThenNumber);
}

/** The HLD that owns the folder an artifact lives in. */
export function rootHldOf(index: SpecIndex, a: SpecArtifact): SpecArtifact | undefined {
  return index.all.find((x) => x.kind === 'hld' && x.hldFolder === a.hldFolder);
}

/** One row of an HLD's Derived Artifacts table. */
export interface DerivedRow {
  artifact: string;
  type: string;
  name: string;
  id?: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The Derived Artifacts table as the real links make it. A row with an ID follows the
 * artifact it names, and goes when nothing derives under that ID any more. A planned
 * row (no ID) takes the ID of a created artifact of the same kind, type and name, or
 * stays as planned. What derives from the HLD and has no row gets one at the end.
 */
export function derivedRows(
  index: SpecIndex,
  hld: SpecArtifact,
  current: DerivedRow[],
): DerivedRow[] {
  const chain = chainOf(index, hld);
  const rowOf = (a: SpecArtifact): DerivedRow => ({
    artifact: a.kind,
    type: typeOf(a),
    name: nameOf(a),
    id: a.id,
  });
  const listed = new Set(current.flatMap((r) => (r.id ? [r.id] : [])));
  const taken = new Set<string>();
  const rows: DerivedRow[] = [];
  for (const row of current) {
    if (row.id) {
      const a = chain.find((x) => x.id === row.id);
      if (a && !taken.has(a.id)) {
        taken.add(a.id);
        rows.push(rowOf(a));
      }
      continue;
    }
    const match = chain.find(
      (a) =>
        !taken.has(a.id) &&
        !listed.has(a.id) &&
        same(a.kind, row.artifact) &&
        same(typeOf(a), row.type) &&
        same(nameOf(a), row.name),
    );
    if (match) {
      taken.add(match.id);
      rows.push(rowOf(match));
    } else rows.push(row);
  }
  for (const a of chain) if (!taken.has(a.id)) rows.push(rowOf(a));
  return rows;
}

/** The Derived Artifacts rows an HLD file holds now; empty when the section is "N/A". */
export function currentDerivedRows(index: SpecIndex, hld: SpecArtifact): DerivedRow[] {
  const def = defOf(hld, index.provider);
  if (!def) return [];
  const value = parseOf(hld, def).sections.derivedArtifacts;
  return Array.isArray(value) ? (value as DerivedRow[]) : [];
}

/** True when the HLD's Derived Artifacts table already says what the links say. */
export function derivedTableInSync(index: SpecIndex, hld: SpecArtifact): boolean {
  const current = currentDerivedRows(index, hld);
  return JSON.stringify(current) === JSON.stringify(derivedRows(index, hld, current));
}

/**
 * Rewrite an HLD's Derived Artifacts table from the links. Only that table changes.
 * Returns whether the file was written.
 */
export function syncDerivedTable(index: SpecIndex, hld: SpecArtifact): boolean {
  const def = defOf(hld, index.provider);
  if (!def || derivedTableInSync(index, hld)) return false;
  const rows = derivedRows(index, hld, currentDerivedRows(index, hld));
  const table = renderSection(def.layout.derivedArtifacts, rows).join('\n\n');
  const next = replaceSectionTable(hld.text, def.headings.derivedArtifacts, table);
  writeFileAtomic(hld.path, next);
  hld.text = next;
  return true;
}
