import { Command } from 'commander';
import { registerAddCommand } from './commands/add.js';
import { registerArtifactsCommand } from './commands/artifacts.js';
import { registerGateCommand } from './commands/gate.js';
import { registerHookCommand } from './commands/hook.js';
import { registerInitCommand } from './commands/init.js';
import { registerPrCommand } from './commands/pr.js';
import { registerServeCommand } from './commands/serve.js';
import { registerServerCommand } from './commands/server.js';
import { registerGuardCommand, registerTicketsCommand } from './commands/tickets.js';
import { registerUpdateCommand } from './commands/update.js';
import { registerUpgradeCommand } from './commands/upgrade.js';
import { checkForUpdate } from './update-check.js';

import { version, name, description } from '../package.json';

const program = new Command();

program
  .name(name)
  .description(description)
  .version(version, '-v, --version', 'output the current version');

registerTicketsCommand(program);
registerGuardCommand(program);
registerServeCommand(program);
registerPrCommand(program);
registerArtifactsCommand(program, version);
registerServerCommand(program, version);
registerGateCommand(program);
registerHookCommand(program);
registerInitCommand(program);
registerAddCommand(program);
registerUpdateCommand(program, name, version);
registerUpgradeCommand(program, name, version);

program
  .parseAsync(process.argv)
  .catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  })
  .finally(() =>
    checkForUpdate(name, version, {
      disabled: process.env.KODI_NO_AUTO_UPDATE === '1' || process.env.CI === 'true',
    }),
  );
