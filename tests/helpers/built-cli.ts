import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'tsup';

const REPO = fileURLToPath(new URL('../../', import.meta.url));

export interface BuiltCli {
  /** A temporary folder of its own, where a test may write too. */
  dir: string;
  /** The built kodi, to run with node. */
  cli: string;
  /** The built file of an entry. */
  file: (entry: string) => string;
  clean: () => void;
}

/**
 * Build kodi from the sources into a temporary folder, so a test can run it as a real
 * process. `entries` are more modules of `src/` to build beside it, by name.
 */
export async function buildCli(...entries: string[]): Promise<BuiltCli> {
  const dir = mkdtempSync(join(tmpdir(), 'kodi-built-cli-'));
  const file = (entry: string) => join(dir, 'dist', `${entry}.mjs`);
  const clean = () => rmSync(dir, { recursive: true, force: true });
  try {
    symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'), 'junction');
    await build({
      config: false,
      silent: true,
      entry: Object.fromEntries(
        ['index', ...entries].map((name) => [name, join(REPO, 'src', `${name}.ts`)]),
      ),
      format: ['esm'],
      target: 'node24',
      external: ['node:sqlite'],
      outDir: join(dir, 'dist'),
      outExtension: () => ({ js: '.mjs' }),
    });
  } catch (e) {
    clean();
    throw e;
  }
  return { dir, cli: file('index'), file, clean };
}
