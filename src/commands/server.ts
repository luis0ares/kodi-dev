import { Command } from 'commander';
import { findProjectRoot } from '../config.js';
import {
  currentProject,
  ensureServer,
  installService,
  runServer,
  stopServer,
  uninstallService,
} from '../server.js';
import { openOrPrint } from './artifacts.js';

/**
 * `kodi server` — the one kodi server for every project on this machine: open it in
 * the browser (starting it in the background when it is not running), printing its
 * URL only when no browser opens. Run in a project, it registers that project first.
 */
export function registerServerCommand(program: Command, version: string): void {
  program
    .command('server')
    .description('Open the kodi server (every project and its artifacts) in the browser')
    .option('--foreground', 'run the server in this terminal (what the service runs)')
    .option('--stop', 'stop the running server')
    .option('--install-service', 'start the server at boot (systemd user unit / launchd agent)')
    .option('--uninstall-service', 'remove that service')
    .action(async (o) => {
      if (o.foreground) return runServer(version);
      if (o.installService) {
        process.stdout.write(`${await installService()}\n`);
        return;
      }
      if (o.uninstallService) {
        process.stdout.write(`${await uninstallService()}\n`);
        return;
      }
      if (o.stop) {
        const pid = await stopServer();
        process.stdout.write(
          pid ? `Stopped the kodi server (pid ${pid}).\n` : 'No kodi server is running.\n',
        );
        return;
      }
      currentProject(findProjectRoot());
      await openOrPrint(`${await ensureServer(version)}/`);
    });
}
