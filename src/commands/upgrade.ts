import { Command } from 'commander';
import spawn from 'cross-spawn';
import { ARTIFACT_KINDS, artifactPaths, findProjectRoot, type BoardConfig } from '../config.js';
import { readlinePrompter, type Prompter } from '../prompt.js';
import { forceUpdate, isNewerVersion } from '../update-check.js';
import {
  InitAbort,
  installHarness,
  readExistingConfig,
  renderInstallReport,
  runInit,
  writeState,
} from './init.js';

export type UpgradeOutcome =
  | { kind: 'upgraded'; from: string; to: string; lines: string[] }
  | { kind: 'reinit'; to: string; lines: string[] }
  | { kind: 'refused'; reason: string };

/**
 * Bring a project's harness to `running`, the kodi version doing the upgrade. A
 * project that records the version that set it up gets everything reinstalled —
 * agents, skills, settings, retired assets removed — with its config kept and the
 * new version recorded. A project that records none is set up again by init, its
 * existing answers offered as defaults. A project set up by a newer kodi is refused:
 * an older harness would replace a newer one.
 */
export async function upgradeProject(
  root: string,
  running: string,
  prompter: Prompter,
  opts: { assetsDir?: string } = {},
): Promise<UpgradeOutcome> {
  const existing = readExistingConfig(root);
  if (!existing?.kodiVersion) {
    // Init again, but a board already configured is kept: only the folders are asked,
    // each prefilled with what the project uses.
    const lines = await runInit(root, prompter, {
      ...opts,
      keepBoard: Boolean(existing),
      kodiVersion: running,
    });
    return { kind: 'reinit', to: running, lines };
  }
  if (isNewerVersion(existing.kodiVersion, running)) {
    return {
      kind: 'refused',
      reason:
        `this project was set up by kodi ${existing.kodiVersion}, newer than the installed ` +
        `${running}. Update kodi first (kodi update).`,
    };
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
    provider: config.provider,
    paths: config.paths,
    assetsDir: opts.assetsDir,
  });
  writeState(root, config);
  for (const k of added) lines.push(`paths.${k}: ${config.paths![k]} (new folder, default)`);
  return { kind: 'upgraded', from: existing.kodiVersion, to: running, lines };
}

/**
 * `kodi upgrade` — install the latest kodi, then bring this project to it. The
 * binary goes first; when it changed, the NEW binary is re-run to upgrade the
 * project, because only it carries the new agents and skills.
 */
export function registerUpgradeCommand(program: Command, pkgName: string, running: string) {
  program
    .command('upgrade')
    .description("Update kodi to the latest version, then reinstall this project's harness with it")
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
      process.stdout.write(`${head}\n${renderInstallReport(lines)}`);
    });
}
