import { fileURLToPath } from 'node:url';

/** The packaged assets directory (agents, skills, templates), resolved next to the bundle. */
export function packagedAssetsDir(): string {
  return fileURLToPath(new URL('../assets/', import.meta.url));
}
