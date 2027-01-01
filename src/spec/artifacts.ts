import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { loadBoardConfig } from '../config.js';
import { isInForce } from '../templates/artifact.js';
import { splitFrontMatter } from '../templates/markdown.js';
import { parseArtifact, type ParsedArtifact } from '../templates/parse.js';
import { templateDef, typesOf, type TemplateDef } from '../templates/registry.js';
import { renderFrontMatter } from '../templates/render.js';
import type { Provider } from '../templates/ticket.js';
import { writeFileAtomic } from './files.js';
import { parseId, scanArtifacts, type SpecKind, type SpecLocation } from './store.js';

/** One artifact file with the front matter it carries. */
export interface SpecArtifact extends SpecLocation {
  text: string;
  /** The front matter as YAML read it; empty when the block is missing or broken. */
  stored: Record<string, unknown>;
  /**
   * The front matter every command reads: what is stored, except in a document not
   * migrated yet, which reads as the migration would leave it.
   */
  frontMatter: Record<string, unknown>;
}

/** Every artifact of a project, read once, with lookups by ID. */
export interface SpecIndex {
  root: string;
  provider: Provider;
  all: SpecArtifact[];
  get(id: string): SpecArtifact | undefined;
}

function readFrontMatter(text: string): Record<string, unknown> {
  const split = splitFrontMatter(text);
  if (!split) return {};
  try {
    const value: unknown = parseYaml(split.yaml);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function readArtifact(loc: SpecLocation): SpecArtifact {
  const text = readFileSync(loc.path, 'utf-8');
  const stored = readFrontMatter(text);
  return { ...loc, text, stored, frontMatter: stored };
}

/** The kinds of document that are replaced, corrected and deprecated. */
export const REPLACEABLE: readonly SpecKind[] = ['prd', 'fdd', 'adr'];

/** The one ID a front matter field holds; undefined when it is empty or not an ID. */
export function idOf(a: SpecArtifact, field: string): string | undefined {
  const value = a.frontMatter[field];
  return typeof value === 'string' && value ? value : undefined;
}

/**
 * Read documents written before `superseded` and `supersedes` existed in the shape they
 * have now: a deprecated one that names its replacement is superseded, and a
 * replacement with no `supersedes` lists the documents that name it.
 */
function readAsMigrated(all: SpecArtifact[], byId: Map<string, SpecArtifact>): void {
  const replacementOf = (a: SpecArtifact): SpecArtifact | undefined => {
    const by = byId.get(idOf(a, 'superseded_by') ?? '');
    return by && by.kind === a.kind && REPLACEABLE.includes(a.kind) ? by : undefined;
  };
  const leadsBack = (a: SpecArtifact): boolean => {
    const seen = new Set<string>();
    let at = replacementOf(a);
    while (at && !seen.has(at.id)) {
      if (at.id === a.id) return true;
      seen.add(at.id);
      at = replacementOf(at);
    }
    return false;
  };
  const replaced = new Map<string, string[]>();
  for (const a of all) {
    const by = replacementOf(a);
    if (!by || leadsBack(a)) continue;
    replaced.set(by.id, [...(replaced.get(by.id) ?? []), a.id]);
    if (a.stored.status === 'deprecated') {
      a.frontMatter = { ...a.frontMatter, status: 'superseded' };
    }
  }
  for (const [id, olds] of replaced) {
    const by = byId.get(id)!;
    if ('supersedes' in by.stored) continue;
    by.frontMatter = Object.fromEntries(
      Object.entries(by.frontMatter).flatMap(([key, value]) =>
        key === 'superseded_by'
          ? [
              [key, value],
              ['supersedes', olds.sort()],
            ]
          : [[key, value]],
      ),
    );
  }
}

/** The board provider of the project that owns the HLD root; local when unreadable. */
export function providerOf(root: string): Provider {
  try {
    return loadBoardConfig(root).provider;
  } catch {
    return 'local';
  }
}

/** Read every artifact under the HLD root `root`. */
export function loadIndex(root: string): SpecIndex {
  const all = scanArtifacts(root).map(readArtifact);
  const byId = new Map(all.map((a) => [a.id, a]));
  readAsMigrated(all, byId);
  return {
    root,
    provider: providerOf(root),
    all,
    get: (ref) => {
      const parsed = parseId(ref);
      return parsed ? byId.get(parsed.id) : undefined;
    },
  };
}

/** The artifact an ID names, or an error that says what is wrong with the reference. */
export function mustGet(index: SpecIndex, ref: string): SpecArtifact {
  const parsed = parseId(ref);
  if (!parsed) throw new Error(`"${ref}" is not an artifact ID (HLD-0001, PRD-0003, …)`);
  const found = index.get(parsed.id);
  if (!found) throw new Error(`${parsed.id} does not exist`);
  return found;
}

export const statusOf = (a: SpecArtifact): string =>
  typeof a.frontMatter.status === 'string' ? a.frontMatter.status : '';
/** Whether a PRD, FDD or ADR is in force: approved, or amended by a correction. */
export const inForce = (a: SpecArtifact): boolean => isInForce(statusOf(a));
export const typeOf = (a: SpecArtifact): string =>
  typeof a.frontMatter.type === 'string' ? a.frontMatter.type : '';
export const nameOf = (a: SpecArtifact): string =>
  typeof a.frontMatter.name === 'string' ? a.frontMatter.name : '';

/** A list field of the front matter (`derived_from`, `related_adrs`, `depends_on`) as IDs. */
export function listOf(a: SpecArtifact, field: string): string[] {
  const value = a.frontMatter[field];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** The template definition an artifact's own front matter selects; undefined when it names none. */
export function defOf(a: SpecArtifact, provider: Provider): TemplateDef | undefined {
  const type = a.kind === 'ticket' ? 'task' : typeOf(a);
  if (!typesOf(a.kind).includes(type)) return undefined;
  return templateDef(a.kind, type, provider);
}

/** The fields a front matter has to hold, in order: every one of its type but the absent optional ones. */
export const expectedFields = (stored: Record<string, unknown>, def: TemplateDef): string[] =>
  def.frontMatterFields.filter((f) => f in stored || !def.optionalFrontMatterFields?.includes(f));

/** An artifact read into the shape of its type. */
export function parseOf(a: SpecArtifact, def: TemplateDef): ParsedArtifact {
  return parseArtifact(a.text, def);
}

/** The text of an artifact with another front matter, its body byte for byte. */
export function withFrontMatter(
  a: SpecArtifact,
  def: TemplateDef,
  frontMatter: Record<string, unknown>,
): string {
  const block = /^---\r?\n[\s\S]*?\r?\n---(?:\r?\n)?/.exec(a.text)?.[0] ?? '';
  const rendered = renderFrontMatter(frontMatter, def.frontMatterFields);
  return (
    (block.includes('\r\n') ? rendered.replace(/\n/g, '\r\n') : rendered) +
    a.text.slice(block.length)
  );
}

/** Record on `a` the text and front matter its file now has. */
export function markWritten(
  a: SpecArtifact,
  text: string,
  frontMatter: Record<string, unknown>,
): void {
  a.text = text;
  a.stored = frontMatter;
  a.frontMatter = frontMatter;
}

/** Replace the front matter block of a file, leaving its body byte for byte. */
export function writeFrontMatter(
  a: SpecArtifact,
  def: TemplateDef,
  frontMatter: Record<string, unknown>,
): void {
  const next = withFrontMatter(a, def, frontMatter);
  writeFileAtomic(a.path, next);
  markWritten(a, next, frontMatter);
}

/** The kinds of document `kodi spec` creates and moves through the document statuses. */
export const DOCUMENT_KINDS = ['hld', 'prd', 'fdd', 'adr'] as const satisfies readonly SpecKind[];
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const isDocument = (a: { kind: SpecKind }): a is { kind: DocumentKind } =>
  a.kind !== 'ticket';
