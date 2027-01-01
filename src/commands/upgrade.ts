import { Command } from 'commander';
import spawn from 'cross-spawn';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import {
  ARTIFACT_KINDS,
  artifactPaths,
  findProjectRoot,
  LEGACY_ARTIFACT_KINDS,
  legacyArtifactPaths,
  type BoardConfig,
} from '../config.js';
import { readlinePrompter, type Prompter } from '../prompt.js';
import {
  migrateDocuments,
  renderDocumentMigration,
  type DocumentMigration,
  type MigrateDeps,
} from '../spec/migrate.js';
import { hldRoot } from '../spec/store.js';
import { forceUpdate, isNewerVersion } from '../update-check.js';
import {
  defaultAssetsDir,
  InitAbort,
  installHarness,
  readExistingConfig,
  RETIRED_ASSETS,
  renderInstallReport,
  runInit,
  writeState,
} from './init.js';

export type UpgradeOutcome =
  | {
      kind: 'upgraded';
      from: string;
      to: string;
      lines: string[];
      /** What a move from kodi 1.x changed in the project; absent on any other upgrade. */
      migration?: string[];
      documents: DocumentMigration;
    }
  | {
      kind: 'reinit';
      to: string;
      lines: string[];
      migration?: string[];
      documents: DocumentMigration;
    }
  | { kind: 'refused'; reason: string };

/** Where the artifact folders of kodi 1.x go: history, read-only from then on. */
export const V1_ARCHIVE = 'docs/kodi-v1';

const major = (version: string | undefined) =>
  Number.parseInt((version ?? '0').split('.')[0] ?? '0', 10) || 0;

/**
 * Whether a project was last set up by kodi 1.x: it records a 1.x version, or records
 * none and still has a 1.x folder, in its config or on disk.
 */
export function isV1Project(root: string, existing: BoardConfig | undefined): boolean {
  if (!existing) return false;
  if (existing.kodiVersion) return major(existing.kodiVersion) < 2;
  const paths = legacyArtifactPaths(existing);
  return LEGACY_ARTIFACT_KINDS.some(
    (k) => existing.paths?.[k] !== undefined || existsSync(join(root, paths[k])),
  );
}

/** Every file under `dir`, as paths relative to it. */
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (at: string) => {
    for (const entry of readdirSync(join(dir, at), { withFileTypes: true })) {
      const rel = join(at, entry.name);
      if (entry.isDirectory()) walk(rel);
      else out.push(rel);
    }
  };
  walk('');
  return out;
}

/** A path beside `target` that is free: `name-2.md`, `name-3.md`, … */
function freeBeside(target: string): string {
  const ext = extname(target);
  const stem = target.slice(0, target.length - ext.length);
  for (let n = 2; ; n++) {
    const candidate = `${stem}-${n}${ext}`;
    if (!existsSync(candidate)) return candidate;
  }
}

/**
 * Move one 1.x folder into the archive, file by file, so a destination that already
 * holds files is merged into. A file whose name is taken there keeps both: the one
 * arriving gets a numbered name. Returns how many files moved.
 */
function moveInto(src: string, dest: string): number {
  const files = filesUnder(src);
  for (const rel of files) {
    let target = join(dest, rel);
    if (existsSync(target)) target = freeBeside(target);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(join(src, rel), target);
  }
  rmSync(src, { recursive: true, force: true });
  return files.length;
}

/** Tickets a 1.x board still had open: every ticket file outside its `done` folder. */
function openTickets(ticketsDir: string): number {
  return filesUnder(ticketsDir).filter(
    (f) => f.endsWith('.md') && f.includes(sep) && !f.startsWith(`done${sep}`),
  ).length;
}

/**
 * Drop what `kodi add` left in a project: the record of installed packs and each
 * pack's block in CLAUDE.md. Skills are installed apart from kodi now, so the ones a
 * pack copied are not removed here, only named for the human to judge.
 */
function removePacks(root: string, shipped: string[]): string[] {
  const lines: string[] = [];
  const record = join(root, '.claude', 'kodi', 'packs.yaml');
  if (existsSync(record)) {
    rmSync(record);
    const folder = dirname(record);
    if (readdirSync(folder).length === 0) rmSync(folder, { recursive: true });
    lines.push('.claude/kodi/packs.yaml (removed: kodi no longer installs skill packs)');
  }
  const claudeMd = join(root, 'CLAUDE.md');
  if (existsSync(claudeMd)) {
    const before = readFileSync(claudeMd, 'utf-8');
    const after = before
      .replace(/<!-- kodi-pack:[^>]*-->[\s\S]*?<!-- \/kodi-pack:[^>]*-->\n?/g, '')
      .replace(/\n{3,}/g, '\n\n');
    if (after !== before) {
      writeFileSync(claudeMd, after, 'utf-8');
      lines.push('CLAUDE.md (skill pack blocks removed)');
    }
  }
  const skills = join(root, '.claude', 'skills');
  const others = existsSync(skills)
    ? readdirSync(skills, { withFileTypes: true })
        // A skill kodi itself retired is removed by the install that follows.
        .filter((e) => !RETIRED_ASSETS.includes(`.claude/skills/${e.name}`))
        .filter((e) => e.isDirectory() && !shipped.includes(e.name))
        .map((e) => e.name)
    : [];
  if (others.length) {
    lines.push(
      `skills kodi does not ship, left in .claude/skills/: ${others.sort().join(', ')}. ` +
        `Delete the ones a skill pack installed; skills are installed apart from kodi now.`,
    );
  }
  return lines;
}

/**
 * Move a kodi 1.x project to the 2.x layout. Each 1.x artifact folder goes to
 * `docs/kodi-v1/<kind>/`, open tickets included; nothing inside a moved file is
 * rewritten and nothing on a remote board is touched. The folders become history:
 * numbering restarts at 0001, since only the `hld` folder is counted from now on.
 */
export function migrateFromV1(
  root: string,
  existing: BoardConfig,
  assetsDir = defaultAssetsDir(),
): string[] {
  const lines: string[] = [];
  const paths = legacyArtifactPaths(existing);
  for (const kind of LEGACY_ARTIFACT_KINDS) {
    const src = resolve(root, paths[kind]);
    const dest = join(root, V1_ARCHIVE, kind);
    // A folder outside the project, or already in the archive, is not kodi's to move.
    if (
      relative(root, src).startsWith('..') ||
      !relative(join(root, V1_ARCHIVE), src).startsWith('..')
    ) {
      continue;
    }
    if (!existsSync(src) || !statSync(src).isDirectory()) continue;
    const open = kind === 'tickets' ? openTickets(src) : 0;
    const moved = moveInto(src, dest);
    lines.push(
      `${paths[kind]}/ -> ${V1_ARCHIVE}/${kind}/ (${moved} file${moved === 1 ? '' : 's'})` +
        (open ? `, ${open} ticket${open === 1 ? '' : 's'} still open` : ''),
    );
  }
  const shipped = existsSync(join(assetsDir, 'skills'))
    ? readdirSync(join(assetsDir, 'skills'))
    : [];
  lines.push(...removePacks(root, shipped));
  return lines;
}

/** The config a 2.x project keeps of a 1.x one: its board, and only the two 2.x folders. */
function withoutV1(existing: BoardConfig): BoardConfig {
  const {
    prefix: _prefix,
    paths: _paths,
    ...board
  } = existing as BoardConfig & {
    prefix?: string;
  };
  return { ...board, paths: artifactPaths(existing) };
}

/**
 * Bring a project's harness to `running`, the kodi version doing the upgrade. A
 * project that records the version that set it up gets everything reinstalled —
 * agents, skills, settings, retired assets removed — with its config kept and the
 * new version recorded. A project that records none is set up again by init, its
 * existing answers offered as defaults. A project set up by a newer kodi is refused:
 * an older harness would replace a newer one. A project coming from kodi 1.x is
 * first moved to the 2.x layout, whatever its board still holds. The last step brings
 * the front matter of its documents to the current statuses and links.
 */
export async function upgradeProject(
  root: string,
  running: string,
  prompter: Prompter,
  opts: { assetsDir?: string; documents?: MigrateDeps } = {},
): Promise<UpgradeOutcome> {
  let existing = readExistingConfig(root);
  if (existing?.kodiVersion && isNewerVersion(existing.kodiVersion, running)) {
    return {
      kind: 'refused',
      reason:
        `this project was set up by kodi ${existing.kodiVersion}, newer than the installed ` +
        `${running}. Update kodi first (kodi update).`,
    };
  }
  let migration: string[] | undefined;
  if (existing && major(running) >= 2 && isV1Project(root, existing)) {
    migration = migrateFromV1(root, existing, opts.assetsDir);
    const from = existing.kodiVersion;
    existing = withoutV1(existing);
    // Written at once, so a later step that fails leaves a config that matches the disk.
    writeState(root, { ...existing, ...(from ? { kodiVersion: from } : {}) });
  }
  if (!existing?.kodiVersion) {
    // Init again, but a board already configured is kept: only the folders are asked,
    // each prefilled with what the project uses.
    const lines = await runInit(root, prompter, {
      assetsDir: opts.assetsDir,
      keepBoard: Boolean(existing),
      kodiVersion: running,
    });
    const documents = migrateDocuments(hldRoot(root), opts.documents);
    return { kind: 'reinit', to: running, lines, migration, documents };
  }
  // A folder kind this kodi added is written with its default, so the file still
  // names every folder; the human can move it by editing the file.
  const added = ARTIFACT_KINDS.filter((k) => !existing.paths?.[k]);
  const config: BoardConfig = {
    ...existing,
    kodiVersion: running,
    paths: artifactPaths(existing),
  };
  const lines = installHarness(root, {
    paths: config.paths,
    assetsDir: opts.assetsDir,
  });
  writeState(root, config);
  for (const k of added) lines.push(`paths.${k}: ${config.paths![k]} (new folder, default)`);
  const documents = migrateDocuments(hldRoot(root), opts.documents);
  return { kind: 'upgraded', from: existing.kodiVersion, to: running, lines, migration, documents };
}

/** What a human reads after a move from kodi 1.x: what moved, and what to run next. */
export function renderMigration(migration: string[]): string {
  return (
    `\nMoved from kodi 1.x to the 2.x layout:\n` +
    migration.map((l) => `  ${l}`).join('\n') +
    `\n\nThe old artifacts are history now: nothing under ${V1_ARCHIVE}/ is read or numbered, ` +
    `links inside those files were left as they were, and numbering restarts at 0001.\n` +
    `Run /kodi-discover next. It is strongly recommended: it migrates the old artifacts ` +
    `to the new layout (HLDs first, then the PRDs, FDDs and ADRs that derive from them).\n`
  );
}

/**
 * `kodi upgrade` — install the latest kodi, then bring this project to it. The
 * binary goes first; when it changed, the NEW binary is re-run to upgrade the
 * project, because only it carries the new agents and skills.
 */
export function registerUpgradeCommand(program: Command, pkgName: string, running: string) {
  program
    .command('upgrade')
    .description(
      "Update kodi to the latest version, then reinstall this project's harness with it; a " +
        'project from kodi 1.x is also moved to the 2.x layout, and its documents get the ' +
        'current statuses and links',
    )
    .option('-d, --dir <path>', 'project directory', process.cwd())
    .option('--no-self-update', 'upgrade the project to the installed kodi, without npm')
    .action(async (o) => {
      const root = findProjectRoot(String(o.dir));

      if (o.selfUpdate !== false) {
        const res = await forceUpdate(pkgName, running);
        if (res.updated) {
          process.stdout.write(`kodi: updated ${running} -> ${res.latest}\n`);
          const child = spawn.sync('kodi', ['upgrade', '--no-self-update', '-d', root], {
            stdio: 'inherit',
          });
          process.exitCode = child.status ?? 1;
          return;
        }
        if (!res.latest) {
          process.stderr.write(
            `kodi: could not reach the npm registry; upgrading the project to the ` +
              `installed ${running}.\n`,
          );
        } else if (!res.alreadyLatest) {
          process.stderr.write(
            `kodi: the update to ${res.latest} failed (npm install -g ${pkgName}@latest); ` +
              `upgrading the project to the installed ${running}.\n`,
          );
        }
      }

      const prompter = readlinePrompter();
      let outcome: UpgradeOutcome;
      try {
        outcome = await upgradeProject(root, running, prompter);
      } catch (e) {
        if (e instanceof InitAbort) {
          process.stderr.write(`\nkodi upgrade aborted — ${e.message}\n`);
          process.exitCode = 1;
          return;
        }
        throw e;
      } finally {
        prompter.close();
      }

      if (outcome.kind === 'refused') {
        process.stderr.write(`kodi upgrade: ${outcome.reason}\n`);
        process.exitCode = 1;
        return;
      }
      const head =
        outcome.kind === 'reinit'
          ? `kodi upgrade: no kodi version recorded here, so init ran again (kodi ${outcome.to})`
          : outcome.from === outcome.to
            ? `kodi upgrade: already on kodi ${outcome.to}; the harness was reinstalled`
            : `kodi upgrade: ${outcome.from} -> ${outcome.to}`;
      const lines = outcome.lines.length ? outcome.lines : ['(nothing changed)'];
      process.stdout.write(
        `${head}\n${renderInstallReport(lines)}` +
          (outcome.migration?.length ? renderMigration(outcome.migration) : '') +
          `\n${renderDocumentMigration(outcome.documents)}`,
      );
      if (outcome.documents.failed) process.exitCode = 1;
    });
}
