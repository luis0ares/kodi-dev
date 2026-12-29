import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { loadBoardConfig } from '../config.js';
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
  return { ...loc, text, frontMatter: readFrontMatter(text) };
}

/** The board provider of the project that owns the HLD root; local when unreadable. */
function providerOf(root: string): Provider {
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

/** An artifact read into the shape of its type. */
export function parseOf(a: SpecArtifact, def: TemplateDef): ParsedArtifact {
  return parseArtifact(a.text, def);
}

/** Replace the front matter block of a file, leaving its body byte for byte. */
export function writeFrontMatter(
  a: SpecArtifact,
  def: TemplateDef,
  frontMatter: Record<string, unknown>,
): void {
  const split = splitFrontMatter(a.text);
  const body = split ? split.body : a.text;
  const next = renderFrontMatter(frontMatter, def.frontMatterFields) + body;
  writeFileAtomic(a.path, next);
  a.text = next;
  a.frontMatter = frontMatter;
}

/** The kinds of document `kodi spec` creates and moves through the document statuses. */
export const DOCUMENT_KINDS = ['hld', 'prd', 'fdd', 'adr'] as const satisfies readonly SpecKind[];
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const isDocument = (a: { kind: SpecKind }): a is { kind: DocumentKind } =>
  a.kind !== 'ticket';
