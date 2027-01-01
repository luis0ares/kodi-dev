import { relative } from 'node:path';
import { findProjectRoot } from '../config.js';
import { readBlocks, table } from '../templates/markdown.js';
import {
  defOf,
  listOf,
  nameOf,
  statusOf,
  typeOf,
  type SpecArtifact,
  type SpecIndex,
} from './artifacts.js';
import { Refused } from './lifecycle.js';
import { correctionsOf } from './links.js';
import { sectionText, subBlocks } from './sections.js';
import { parseId } from './store.js';

/** An artifact ID in running text, with the part of the artifact it cites after `#`. */
const CITATION_RE = /\b((?:HLD|PRD|FDD|ADR)-\d{4})(?:#([A-Za-z0-9][A-Za-z0-9-]*))?/g;

/** The section that holds an ADR's decision, per type. */
const DECISION_HEADING: Record<string, string> = {
  lightweight: 'Decision',
  full: 'Decision Outcome',
};

/** What the ticket cites of each artifact: artifact ID -> the anchors after `#`. */
function citations(ticket: SpecArtifact): Map<string, Set<string>> {
  const cited = new Map<string, Set<string>>();
  const note = (id: string, anchor?: string) => {
    const anchors = cited.get(id) ?? new Set<string>();
    if (anchor) anchors.add(anchor);
    cited.set(id, anchors);
  };
  for (const id of [...listOf(ticket, 'derived_from'), ...listOf(ticket, 'related_adrs')]) note(id);
  for (const m of ticket.text.matchAll(CITATION_RE)) note(m[1], m[2]);
  return cited;
}

/**
 * The piece of a document one anchor names. A local ID (`FR-02`, `US-01`, `UC-01`)
 * gives the table row that starts with it and any `###` block headed by it; a
 * section name gives the whole section.
 */
function cite(a: SpecArtifact, headings: string[], anchor: string): string | undefined {
  const wanted = anchor.toLowerCase();
  const section = headings.find((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '-') === wanted);
  if (section) return sectionText(a.text, section);

  const pieces: string[] = [];
  for (const heading of headings) {
    const body = sectionText(a.text, heading);
    if (!body) continue;
    for (const block of readBlocks(body)) {
      if (block.type !== 'table') continue;
      const row = block.rows.find((r) => r[0]?.toLowerCase() === wanted);
      if (row) pieces.push(table(block.header, [row]));
    }
    for (const block of subBlocks(body)) {
      if (new RegExp(`^${wanted}\\b`, 'i').test(block.heading)) {
        pieces.push(`### ${block.heading}\n\n${block.text}`);
      }
    }
  }
  return pieces.length ? pieces.join('\n\n') : undefined;
}

/** One line per correction in force of an amended document, each before its own corrections. */
function correctionLines(index: SpecIndex, a: SpecArtifact): string[] {
  if (statusOf(a) !== 'amended') return [];
  const project = findProjectRoot(index.root);
  return correctionsOf(index, a).map(
    (c) =>
      `Corrected by: ${c.id} — ${nameOf(c)} (${relative(project, c.path)}). Read it with this ` +
      'document; where they differ, the correction holds.',
  );
}

/**
 * What the build of a ticket needs to read: the whole ticket, then, from each
 * artifact it points to, only what it cites. An ADR gives its decision; a PRD or FDD
 * gives the requirements and sections the ticket names as `PRD-0003#FR-02`. An amended
 * one also names its corrections. Never a whole document.
 */
export function ticketContext(index: SpecIndex, ticket: SpecArtifact): string {
  if (ticket.kind !== 'ticket') throw new Refused(`${ticket.id} is not a ticket`);
  const out: string[] = [ticket.text.trimEnd()];
  for (const [id, anchors] of citations(ticket)) {
    const a = index.get(id);
    if (!a) {
      out.push(`## ${id}\n\n(does not exist)`);
      continue;
    }
    const def = defOf(a, index.provider);
    const head = `## ${a.id} — ${nameOf(a)} (${a.kind} ${typeOf(a)}, ${statusOf(a)})`;
    const headings = def ? Object.values(def.headings) : [];
    const corrections = correctionLines(index, a);
    const parts: string[] = [];
    if (a.kind === 'adr') {
      const heading = DECISION_HEADING[typeOf(a)];
      const decision = heading && sectionText(a.text, heading);
      parts.push(`### ${heading ?? 'Decision'}\n\n${decision || '(empty)'}`);
    }
    for (const anchor of anchors) {
      const text = cite(a, headings, anchor);
      parts.push(`### ${a.id}#${anchor}\n\n${text ?? '(not found in the document)'}`);
    }
    if (!parts.length) parts.push('(the ticket cites no part of this document)');
    const top = corrections.length ? [head, corrections.join('\n')] : [head];
    out.push([...top, ...parts].join('\n\n'));
  }
  return out.join('\n\n---\n\n') + '\n';
}

/** The ticket a key names, in any of the forms a human types it. */
export function ticketRef(ref: string): string | undefined {
  const parsed = parseId(ref);
  return parsed?.kind === 'ticket' ? parsed.id : undefined;
}
