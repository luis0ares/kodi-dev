import { Command } from 'commander';
import {
  changedFiles,
  diffBase,
  loadGateConfig,
  planChecks,
  renderResults,
  repoRoot,
  runChecks,
  runShell,
  truncate,
  withGateLock,
} from '../gate.js';

/**
 * `kodi gate` — the project's checks, as the ```kodi-gate block in CLAUDE.md declares
 * them. `--scoped` runs only the checks whose paths changed; `--full` runs the full
 * gate, which only the closing ticket and an autopilot run's closing step may do.
 */
export function registerGateCommand(program: Command) {
  program
    .command('gate')
    .description("Run the project's checks from the kodi-gate block in CLAUDE.md")
    .option('--scoped [paths...]', 'run only the checks matching these paths (default: the diff)')
    .option('--full', "run the project's full gate (needs --confirm)", false)
    .option('--confirm', 'confirm a --full run: it is the closing ticket or the autopilot close')
    .action((o) => {
      const root = repoRoot();
      if (!root) throw new Error('kodi gate: not inside a git repository.');
      const cfg = loadGateConfig(root);
      if (!cfg) {
        throw new Error(
          'kodi gate: CLAUDE.md has no ```kodi-gate block, so there is no gate to run. ' +
            '/kodi.discover writes one.',
        );
      }

      if (o.full) {
        if (o.scoped) throw new Error('kodi gate: --full and --scoped are mutually exclusive.');
        if (!cfg.full) throw new Error('kodi gate: the kodi-gate block declares no `full` gate.');
        if (!o.confirm) {
          throw new Error(
            'kodi gate --full: the full gate belongs to the closing ticket only. Re-run with --confirm when this is it.',
          );
        }
        const res = withGateLock(root, () =>
          runShell(cfg.full!, root, { ...process.env, KODI_FULL_GATE: '1' }),
        );
        process.stdout.write(
          `${res.code === 0 ? 'ok  ' : 'FAIL'}  full: ${cfg.full}\n` +
            (res.code === 0 ? '' : `\n${truncate(res.output)}\n`),
        );
        process.exitCode = res.code === 0 ? 0 : 1;
        return;
      }

      const named: string[] | undefined = Array.isArray(o.scoped) ? o.scoped : undefined;
      const paths = named?.length ? named : changedFiles(root, diffBase(root));
      if (!paths.length) {
        process.stdout.write('kodi gate: nothing changed, nothing to check.\n');
        return;
      }
      const planned = planChecks(cfg.scoped, paths, root);
      if (!planned.length) {
        process.stdout.write('kodi gate: no scoped check matches these paths.\n');
        return;
      }
      const results = runChecks(root, planned);
      process.stdout.write(renderResults(results) + '\n');
      if (results.some((r) => r.code !== 0)) process.exitCode = 1;
    });
}
