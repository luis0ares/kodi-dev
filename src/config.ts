import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

export const PROVIDERS = ['local', 'azure'] as const;
export type ProviderName = (typeof PROVIDERS)[number];

/**
 * The board column mapping — a display column name per logical status: the real
 * Azure BOARD COLUMNS the user sees (which may outnumber the work-item states,
 * since multiple columns can share one state). Discovered/confirmed by `kodi init`.
 */
export interface ColumnMap {
  /** Column a new issue lands in (e.g. "To Do"). */
  todo: string;
  inProgress?: string;
  toReview?: string;
  done?: string;
}

/**
 * Every folder kodi writes an artifact to, relative to the project root. They live
 * here, in one place, rather than in CLAUDE.md or any agent: the CLI, the hooks and
 * every agent read them from this file.
 */
export const ARTIFACT_KINDS = ['design', 'hld'] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];
export type ArtifactPaths = Record<ArtifactKind, string>;

/** What each folder holds, as `kodi init` asks for it. */
export const ARTIFACT_DESCRIPTIONS: Record<ArtifactKind, string> = {
  design: 'approved design artifacts: canvases, frames, HTML prototypes',
  hld: 'one folder per HLD, holding the HLD and its PRDs, FDDs, ADRs and tickets',
};

export const DEFAULT_ARTIFACT_PATHS: ArtifactPaths = {
  design: 'docs/artifacts',
  hld: 'docs/hld',
};

/** The folders a kodi 1.x project kept its artifacts in, one per kind. */
export const LEGACY_ARTIFACT_KINDS = [
  'prd',
  'plan',
  'adr',
  'tickets',
  'autopilot',
  'security',
  'diagrams',
] as const;
export type LegacyArtifactKind = (typeof LEGACY_ARTIFACT_KINDS)[number];
export type LegacyArtifactPaths = Record<LegacyArtifactKind, string>;

export const LEGACY_ARTIFACT_PATHS: LegacyArtifactPaths = {
  prd: 'docs/prd',
  plan: 'docs/plan',
  adr: 'docs/adr',
  tickets: 'docs/tickets',
  autopilot: 'docs/autopilot',
  security: 'docs/security',
  diagrams: 'docs/diagrams',
};

/** A configured folder without its trailing slash or leading `./`. */
function cleanPath(p: string): string {
  return p.replace(/\/+$/, '').replace(/^\.\//, '');
}

/** The configured folders, with the default for any kind the file does not set. */
export function artifactPaths(cfg: Pick<BoardConfig, 'paths'> = {}): ArtifactPaths {
  const out = { ...DEFAULT_ARTIFACT_PATHS };
  for (const kind of ARTIFACT_KINDS) {
    const p = cfg.paths?.[kind];
    if (p) out[kind] = cleanPath(p);
  }
  return out;
}

/** The 1.x folders of a project: what its config still names, else the 1.x default. */
export function legacyArtifactPaths(cfg: Pick<BoardConfig, 'paths'> = {}): LegacyArtifactPaths {
  const out = { ...LEGACY_ARTIFACT_PATHS };
  for (const kind of LEGACY_ARTIFACT_KINDS) {
    const p = cfg.paths?.[kind];
    if (p) out[kind] = cleanPath(p);
  }
  return out;
}

export interface BoardConfig {
  provider: ProviderName;
  /**
   * The kodi version that last installed this project's harness, written by
   * `kodi init` and `kodi upgrade`. Absent on a project an older kodi set up.
   */
  kodiVersion?: string;
  /**
   * Where each kind of artifact is written. A kind left out takes its default. A
   * project not yet upgraded from kodi 1.x may still name its old folders here.
   */
  paths?: Partial<ArtifactPaths> & Partial<LegacyArtifactPaths>;
  /** Azure org URL (e.g. https://dev.azure.com/org). */
  organization?: string;
  /** Azure project name. */
  project?: string;
  /** Azure team that owns the board (needed to resolve board columns). */
  team?: string;
  /** Azure board name whose columns kodi drives (e.g. "Issues"). */
  board?: string;
  /**
   * Azure only: chosen board-column name → the work-item state (`System.State`) it
   * maps to. Runtime moves set BOTH the board column and this state so the card
   * lands in the exact column even when several columns share a state. A column
   * absent here maps to itself (boards where column name == state name).
   */
  columnStates?: Record<string, string>;
  /** Repository for PRs (bare name). */
  repository?: string;
  /** Board status→column map (Azure states). */
  columns?: ColumnMap;
  /**
   * Default target branch for `kodi pr create` (the branch PRs merge into), chosen
   * from the remote's real branches during `kodi init`. Only set for the azure
   * provider. `--target` on the command overrides it.
   */
  prTarget?: string;
  /**
   * Where `kodi tickets start --worktree` creates worktrees, relative to the
   * project root (the directory `.claude/kodi-dev.yaml` lives under). Defaults
   * to {@link DEFAULT_WORKTREES_DIR} when unset.
   */
  worktreesDir?: string;
  /**
   * The branch `kodi tickets start` bases a NEW `slice/<key>` branch (or
   * worktree) on. Unset means "the current active branch" — the default git
   * behavior of branching from whatever is checked out. Set this to always cut
   * slices from a fixed integration branch (e.g. `develop`) regardless of what
   * happens to be checked out at the time. Ignored when the slice branch already
   * exists (re-running `start` just reuses it).
   */
  sourceBranch?: string;
  /** How many engineers build at once ({@link DEFAULT_ENGINEERS} when unset). */
  engineers?: number;
  /**
   * Files or folders of the main checkout linked into a new worktree, relative to the
   * project root. Unset links {@link DEFAULT_WORKTREE_LINKS}; an empty list links nothing.
   */
  worktreeLinks?: string[];
  /** Commands the shell runs, in order, at the project root of a new worktree. */
  worktreeCommands?: string[];
}

const DEFAULTS: BoardConfig = { provider: 'local' };

/** Default location for `kodi tickets start --worktree`, relative to the project
 * root — alongside `.claude/kodi-dev.yaml`. Overridable via `worktreesDir` in
 * `kodi-dev.yaml`. */
export const DEFAULT_WORKTREES_DIR = '.claude/worktrees';

export const DEFAULT_ENGINEERS = 3;
export const DEFAULT_WORKTREE_LINKS = ['.env'];

/** What a new worktree is prepared with. */
export interface WorktreeSettings {
  links: string[];
  /** The project named the links itself, so each one must exist. */
  linksListed: boolean;
  commands: string[];
}

function invalid(problem: string): Error {
  return new Error(`${STATE_FILE}: ${problem}`);
}

const isFilled = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** How many engineers build at once; throws when the configured number is not valid. */
export function engineersOf(cfg: Pick<BoardConfig, 'engineers'>): number {
  const n: unknown = cfg.engineers;
  if (n === undefined) return DEFAULT_ENGINEERS;
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 1) {
    throw invalid('engineers must be a whole number, 1 or more');
  }
  return n;
}

/** The links and commands of a new worktree; throws when one is not valid. */
export function worktreeSettings(
  cfg: Pick<BoardConfig, 'worktreeLinks' | 'worktreeCommands'>,
): WorktreeSettings {
  const links: unknown = cfg.worktreeLinks;
  const commands: unknown = cfg.worktreeCommands;
  if (links !== undefined && !(Array.isArray(links) && links.every(isFilled))) {
    throw invalid('worktreeLinks must be a list of paths');
  }
  if (commands !== undefined && !(Array.isArray(commands) && commands.every(isFilled))) {
    throw invalid('worktreeCommands must be a list of commands, none empty');
  }
  const clean = ((links as string[] | undefined) ?? DEFAULT_WORKTREE_LINKS).map((link) => {
    const path = normalize(link).replace(/[\\/]+$/, '');
    if (isAbsolute(path) || path === '.' || /^\.\.($|[\\/])/.test(path)) {
      throw invalid(`worktreeLinks: ${link} is outside the project`);
    }
    return path;
  });
  return {
    links: clean,
    linksListed: links !== undefined,
    commands: (commands as string[] | undefined) ?? [],
  };
}

/** The kodi state file name (per-project, non-secret). */
export const STATE_FILE = 'kodi-dev.yaml';

/** Path to the state file inside a project root. */
export function stateFilePath(root: string): string {
  return join(root, '.claude', STATE_FILE);
}

/**
 * Find the project root by walking up from `cwd` for a `.claude/kodi-dev.yaml`.
 * Falls back to `cwd` when none is found (fresh project / local default), so the
 * CLI works from any subdirectory of a configured project.
 */
export function findProjectRoot(cwd = process.cwd()): string {
  let dir = cwd;
  while (true) {
    if (existsSync(stateFilePath(dir))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return cwd;
    dir = parent;
  }
}

/**
 * Resolve the active board config from `.claude/kodi-dev.yaml` (searched upward
 * from cwd). Falls back to the local provider so the CLI works unconfigured.
 *
 * An unsupported provider throws rather than falling back: a project still set to a
 * remote board kodi no longer drives would otherwise start writing local tickets.
 */
export function loadBoardConfig(cwd = process.cwd()): BoardConfig {
  const path = stateFilePath(findProjectRoot(cwd));
  if (!existsSync(path)) return { ...DEFAULTS };
  let raw: Partial<BoardConfig>;
  try {
    raw = parseYaml(readFileSync(path, 'utf-8')) ?? {};
  } catch {
    return { ...DEFAULTS };
  }
  const provider = raw.provider as string | undefined;
  if (provider && !(PROVIDERS as readonly string[]).includes(provider)) {
    throw new Error(
      `provider "${provider}" is not supported: kodi drives ${PROVIDERS.join(' and ')}. ` +
        `Run \`kodi init\` to switch this project.`,
    );
  }
  return { ...DEFAULTS, ...raw };
}

/** Persist the board config to the project's `.claude/kodi-dev.yaml`. */
export function writeBoardConfig(root: string, config: BoardConfig): string {
  const path = stateFilePath(root);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, stringifyYaml(config), 'utf-8');
  return path;
}
