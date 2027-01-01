import { relative } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { findProjectRoot } from '../config.js';
import { DocumentStatus } from '../templates/artifact.js';
import { splitFrontMatter } from '../templates/markdown.js';
import type { Provider } from '../templates/ticket.js';
import {
  defOf,
  expectedFields,
  idOf,
  listOf,
  providerOf,
  readArtifact,
  REPLACEABLE,
  statusOf,
  withFrontMatter,
  type SpecArtifact,
} from './artifacts.js';
import { writeFileAtomic } from './files.js';
import { parseId, scanArtifacts, type SpecLocation } from './store.js';

/** What the migration did with the documents of a project. Paths are from its root. */
export interface DocumentMigration {
  changed: Array<{ path: string; what: string }>;
  /** Documents left as they are, each with why. */
  skipped: Array<{ path: string; why: string }>;
  /** Deprecated with neither a replacement nor a reason. */
  withoutReason: Array<{ id: string; path: string }>;
  /** Whether a document that had to change could not be written. */
  failed: boolean;
}

export interface MigrateDeps {
  write?: (path: string, content: string) => void;
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Why a document's own front matter cannot be trusted; undefined when it can. */
function unreadable(a: SpecArtifact, provider: Provider): string | undefined {
  const split = splitFrontMatter(a.text);
  if (!split) return 'it does not start with a front matter block';
  try {
    parseYaml(split.yaml);
  } catch {
    return 'front matter is not valid YAML';
  }
  const { artifact, type, status } = a.stored;
  if (artifact !== a.kind) return `artifact "${String(artifact)}" is not ${a.kind}`;
  const def = defOf(a, provider);
  if (!def) return `type "${String(type)}" is unknown`;
  if (!DocumentStatus.safeParse(status).success) return `status "${String(status)}" is unknown`;
  if (Object.keys(a.stored).join() !== expectedFields(a.stored, def).join()) {
    return 'front matter fields are not the ones kodi writes, in their order';
  }
  const by = a.stored.superseded_by;
  if (by !== null && (typeof by !== 'string' || parseId(by)?.id !== by)) {
    return `superseded_by "${String(by)}" is not an ID`;
  }
  const olds = a.stored.supersedes;
  if (olds !== undefined && listOf(a, 'supersedes').length !== (olds as unknown[] | null)?.length) {
    return 'supersedes is not a list of IDs';
  }
  return undefined;
}

/** Why the replacement a document names cannot be followed; undefined when it can. */
function brokenReplacement(
  a: SpecArtifact,
  byId: Map<string, SpecArtifact>,
  skipped: Map<string, string>,
): string | undefined {
  const id = idOf(a, 'superseded_by');
  if (!id) return undefined;
  if (id === a.id) return 'superseded_by names itself';
  if (parseId(id)?.kind !== a.kind) return `superseded_by ${id} is of another kind`;
  if (skipped.has(id)) return `superseded_by ${id} was skipped`;
  if (!byId.has(id)) return `superseded_by ${id} does not exist`;
  const seen = new Set<string>();
  for (let at = byId.get(id); at && !seen.has(at.id);) {
    if (at.id === a.id) return `superseded_by ${id} leads back to it`;
    seen.add(at.id);
    at = byId.get(idOf(at, 'superseded_by') ?? '');
  }
  return undefined;
}

/** How many replacements follow a document. */
function replacementsAfter(a: SpecArtifact, byId: Map<string, SpecArtifact>): number {
  const by = byId.get(idOf(a, 'superseded_by') ?? '');
  return by ? 1 + replacementsAfter(by, byId) : 0;
}

/**
 * Bring the front matter of every PRD, FDD and ADR under `root` to the statuses and links
 * documents have now: a deprecated one that names its replacement becomes superseded, and
 * a replacement lists what names it. The text below the front matter is kept byte for
 * byte, a document that cannot be read is skipped, and a second run changes nothing.
 */
export function migrateDocuments(root: string, deps: MigrateDeps = {}): DocumentMigration {
  const write = deps.write ?? writeFileAtomic;
  const provider = providerOf(root);
  const project = findProjectRoot(root);
  const shown = (loc: SpecLocation) => relative(project, loc.path);
  const report: DocumentMigration = { changed: [], skipped: [], withoutReason: [], failed: false };

  const locations = scanArtifacts(root)
    .filter((l) => REPLACEABLE.includes(l.kind))
    .sort(
      (a, b) => REPLACEABLE.indexOf(a.kind) - REPLACEABLE.indexOf(b.kind) || a.number - b.number,
    );
  const byId = new Map<string, SpecArtifact>();
  const skipped = new Map<string, string>();
  for (const loc of locations) {
    if (locations.some((x) => x !== loc && x.id === loc.id)) {
      skipped.set(loc.id, `another file is ${loc.id} too`);
      continue;
    }
    try {
      const a = readArtifact(loc);
      const why = unreadable(a, provider);
      if (why) skipped.set(a.id, why);
      else byId.set(a.id, a);
    } catch (e) {
      skipped.set(loc.id, `could not be read (${messageOf(e)})`);
    }
  }
  // Skipping one document breaks the links of those it replaces, so look again until none breaks.
  for (let found = true; found;) {
    const broken = [...byId.values()].flatMap((a) => {
      const why = brokenReplacement(a, byId, skipped);
      return why ? [{ id: a.id, why }] : [];
    });
    for (const { id, why } of broken) {
      byId.delete(id);
      skipped.set(id, why);
    }
    found = broken.length > 0;
  }
  for (const loc of locations) {
    const why = skipped.get(loc.id);
    if (why) report.skipped.push({ path: shown(loc), why });
  }

  const documents = [...byId.values()];
  const changes = documents.flatMap((a) => {
    const what: string[] = [];
    const next = { ...a.stored };
    const by = idOf(a, 'superseded_by');
    if (statusOf(a) === 'deprecated') {
      if (by) {
        next.status = 'superseded';
        what.push(`deprecated -> superseded (superseded_by ${by})`);
      } else if (!idOf(a, 'deprecated_reason')) {
        report.withoutReason.push({ id: a.id, path: shown(a) });
      }
    }
    const listed = listOf(a, 'supersedes');
    const missing = documents
      .filter((x) => idOf(x, 'superseded_by') === a.id && !listed.includes(x.id))
      .map((x) => x.id);
    if (missing.length) {
      next.supersedes = [...listed, ...missing].sort();
      what.push(`supersedes ${missing.join(', ')}`);
    }
    return what.length ? [{ a, next, what: what.join('; ') }] : [];
  });
  const order = [...changes].sort(
    (x, y) => replacementsAfter(x.a, byId) - replacementsAfter(y.a, byId),
  );
  const errors = new Map<string, string>();
  for (const { a, next } of order) {
    try {
      write(a.path, withFrontMatter(a, defOf(a, provider)!, next));
    } catch (e) {
      errors.set(a.id, messageOf(e));
    }
  }
  for (const { a, what } of changes) {
    const error = errors.get(a.id);
    if (error === undefined) report.changed.push({ path: shown(a), what });
    else {
      report.failed = true;
      report.skipped.push({
        path: shown(a),
        why: `could not be written (${error}); run kodi upgrade again`,
      });
    }
  }
  return report;
}

/** The report a human reads at the end of an upgrade. */
export function renderDocumentMigration(m: DocumentMigration): string {
  const part = (heading: string, rows: string[]) =>
    rows.length ? [`${heading}\n${rows.map((r) => `  ${r}\n`).join('')}`] : [];
  const parts = [
    ...part(
      'Documents migrated (front matter only; review them with git diff):',
      m.changed.map((c) => `${c.path}: ${c.what}`),
    ),
    ...part(
      'Documents skipped, not changed:',
      m.skipped.map((s) => `${s.path}: ${s.why}`),
    ),
    ...part(
      'Deprecated with no replacement and no reason. Tell the session why each one stopped being true:',
      m.withoutReason.map(
        (d) =>
          `${d.id}  ${d.path}: kodi spec deprecate ${d.id} --reason "<why>", ` +
          'after the approval question',
      ),
    ),
  ];
  return parts.length ? parts.join('\n') : 'Documents: nothing to migrate.\n';
}
