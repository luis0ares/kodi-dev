import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { artifactPaths, findProjectRoot, loadBoardConfig } from '../config.js';

/**
 * Where artifacts live on disk. Each HLD owns one folder under the `hld` path; the
 * HLD file sits in it, and everything derived from that HLD sits in a sub-folder per
 * kind:
 *
 *   <hld>/0001-<slug>/hld-0001-<slug>.md
 *   <hld>/0001-<slug>/prds/prd-0003-<slug>.md
 *   <hld>/0001-<slug>/tickets/task-0012-<slug>.md
 *
 * An ID is its kind and a number, and the number is unique per kind across every
 * HLD folder, so an ID resolves to one file whatever folder holds it.
 */
export const SPEC_KINDS = ['hld', 'prd', 'fdd', 'adr', 'ticket'] as const;
export type SpecKind = (typeof SPEC_KINDS)[number];

/** The upper-case prefix of an ID, per kind (`PRD-0003`, `TASK-0012`). */
export const ID_PREFIX: Record<SpecKind, string> = {
  hld: 'HLD',
  prd: 'PRD',
  fdd: 'FDD',
  adr: 'ADR',
  ticket: 'TASK',
};

/** The sub-folder of an HLD folder that holds a kind; the HLD file sits at its root. */
export const KIND_FOLDER: Record<SpecKind, string> = {
  hld: '',
  prd: 'prds',
  fdd: 'fdds',
  adr: 'adrs',
  ticket: 'tickets',
};

const ID_WIDTH = 4;
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const HLD_FOLDER_RE = new RegExp(`^(\\d{${ID_WIDTH}})-(${SLUG})$`);

/** One artifact file found on disk. */
export interface SpecLocation {
  id: string;
  kind: SpecKind;
  number: number;
  slug: string;
  /** Absolute path of the file. */
  path: string;
  /** Absolute path of the HLD folder the file lives in. */
  hldFolder: string;
}

/** The absolute `hld` folder of the project `cwd` is in. */
export function hldRoot(cwd = process.cwd()): string {
  const root = findProjectRoot(cwd);
  return join(root, artifactPaths(loadBoardConfig(root)).hld);
}

export function formatId(kind: SpecKind, number: number): string {
  return `${ID_PREFIX[kind]}-${String(number).padStart(ID_WIDTH, '0')}`;
}

/**
 * Read an ID as typed by a human: any case, with or without the zero padding
 * (`prd-3` is `PRD-0003`). Returns undefined for anything that is not an ID.
 */
export function parseId(ref: string): { id: string; kind: SpecKind; number: number } | undefined {
  const m = /^([A-Za-z]+)-0*(\d{1,4})$/.exec(ref.trim());
  if (!m) return undefined;
  const kind = SPEC_KINDS.find((k) => ID_PREFIX[k] === m[1].toUpperCase());
  if (!kind) return undefined;
  const number = Number(m[2]);
  return { id: formatId(kind, number), kind, number };
}

/** The lower-case prefix of a file name, per kind (`prd-0003-…`, `task-0012-…`). */
function filePrefix(kind: SpecKind): string {
  return ID_PREFIX[kind].toLowerCase();
}

export function hldFolderName(number: number, slug: string): string {
  return `${String(number).padStart(ID_WIDTH, '0')}-${slug}`;
}

export function artifactFileName(kind: SpecKind, number: number, slug: string): string {
  return `${filePrefix(kind)}-${String(number).padStart(ID_WIDTH, '0')}-${slug}.md`;
}

/** The path a new artifact of `kind` takes inside an HLD folder. */
export function artifactPathIn(
  hldFolder: string,
  kind: SpecKind,
  number: number,
  slug: string,
): string {
  return join(hldFolder, KIND_FOLDER[kind], artifactFileName(kind, number, slug));
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** The artifact files of one kind directly inside `dir`. */
function filesOfKind(dir: string, kind: SpecKind, hldFolder: string): SpecLocation[] {
  if (!isDirectory(dir)) return [];
  const re = new RegExp(`^${filePrefix(kind)}-(\\d{${ID_WIDTH}})-(${SLUG})\\.md$`);
  const found: SpecLocation[] = [];
  for (const name of readdirSync(dir).sort()) {
    const m = re.exec(name);
    if (!m) continue;
    const number = Number(m[1]);
    found.push({
      id: formatId(kind, number),
      kind,
      number,
      slug: m[2],
      path: join(dir, name),
      hldFolder,
    });
  }
  return found;
}

/** The HLD folders under `root`, in number order. */
function hldFolders(root: string): Array<{ path: string; number: number }> {
  if (!existsSync(root)) return [];
  const folders: Array<{ path: string; number: number }> = [];
  for (const name of readdirSync(root).sort()) {
    const m = HLD_FOLDER_RE.exec(name);
    const path = join(root, name);
    if (m && isDirectory(path)) folders.push({ path, number: Number(m[1]) });
  }
  return folders;
}

/** Every artifact under the HLD root `root`, HLD folder by HLD folder. */
export function scanArtifacts(root: string): SpecLocation[] {
  const found: SpecLocation[] = [];
  for (const folder of hldFolders(root)) {
    for (const kind of SPEC_KINDS) {
      found.push(...filesOfKind(join(folder.path, KIND_FOLDER[kind]), kind, folder.path));
    }
  }
  return found;
}

/** The file an ID names, whatever HLD folder it is in; undefined when there is none. */
export function resolveId(root: string, ref: string): SpecLocation | undefined {
  const parsed = parseId(ref);
  if (!parsed) return undefined;
  return scanArtifacts(root).find((a) => a.id === parsed.id);
}

/** The HLD that owns the folder an artifact lives in; an HLD is its own. */
export function hldOf(root: string, artifact: SpecLocation): SpecLocation | undefined {
  return scanArtifacts(root).find((a) => a.kind === 'hld' && a.hldFolder === artifact.hldFolder);
}

/**
 * The number the next artifact of `kind` gets: the highest one in the project plus
 * one. An HLD folder counts as taken even before its HLD file is written.
 */
export function nextNumber(root: string, kind: SpecKind): number {
  const taken = scanArtifacts(root)
    .filter((a) => a.kind === kind)
    .map((a) => a.number);
  if (kind === 'hld') taken.push(...hldFolders(root).map((f) => f.number));
  return Math.max(0, ...taken) + 1;
}

export function nextId(root: string, kind: SpecKind): string {
  return formatId(kind, nextNumber(root, kind));
}
