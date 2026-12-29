// Which kodi project a board page shows, and where its artifacts live.
//
// The kodi server registers projects in `~/.kodi/projects.json` (or `$KODI_HOME`):
// project slug → project root. A project keeps one folder per HLD under the folder
// its `.claude/kodi-dev.yaml` names as `paths.hld`, default `docs/hld`; tickets and
// documents all live in there.
//
// SECURITY: the project name comes from the URL and is only ever a KEY into that
// list (own property, slug-shaped). No path is ever built from it, so a request can
// reach only the folder of a project kodi registered.

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';

const DEFAULT_HLD = 'docs/hld';
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

function kodiHome(): string {
  return process.env.KODI_HOME || join(homedir(), '.kodi');
}

/** The project's root from the kodi project list, or null when it is not there. */
export function projectRoot(project: string): string | null {
  if (!SLUG.test(project)) return null;
  try {
    const list = JSON.parse(readFileSync(join(kodiHome(), 'projects.json'), 'utf-8')) as {
      projects?: Record<string, unknown>;
    };
    const projects = list.projects ?? {};
    if (!Object.prototype.hasOwnProperty.call(projects, project)) return null;
    const root = projects[project];
    return typeof root === 'string' && existsSync(root) ? root : null;
  } catch {
    return null;
  }
}

/** The absolute HLD folder of a registered project, or null. */
export function hldDirFor(project: string): string | null {
  const root = projectRoot(project);
  if (root === null) return null;
  let rel = DEFAULT_HLD;
  try {
    const cfg = parse(readFileSync(join(root, '.claude', 'kodi-dev.yaml'), 'utf-8')) as {
      paths?: { hld?: unknown };
    } | null;
    const configured = cfg?.paths?.hld;
    if (typeof configured === 'string' && configured.trim()) {
      rel = configured.trim().replace(/\/+$/, '').replace(/^\.\//, '');
    }
  } catch {
    /* no config: the default folder */
  }
  return resolve(root, rel);
}

/**
 * The kodi server this board belongs to, from `KODI_SERVER_URL`. Only a loopback
 * address is accepted: the board asks nothing of any other host.
 */
export function serverUrl(): string | null {
  const raw = process.env.KODI_SERVER_URL;
  if (typeof raw !== 'string') return null;
  return /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(raw.trim()) ? raw.trim() : null;
}
