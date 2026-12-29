import { existsSync } from 'node:fs';
import { listArtifacts } from './artifacts.js';
import { loadIndex } from './spec/artifacts.js';
import { hldRoot } from './spec/store.js';

/**
 * The shell every page of the kodi server shares: the sidebar of a project, with its
 * pages and their counts, the project switcher, and the theme and collapse buttons.
 * Its look is `assets/shell/shell.css`; `assets/shell/shell.js` runs the buttons. The
 * board draws the same sidebar from `projectsSummary`, served as JSON.
 */

/** One project as the sidebar shows it. */
export interface ShellProject {
  slug: string;
  root: string;
  artifacts: number;
  tickets: number;
  documents: number;
}

/** A page of a project the sidebar links to. */
export type ShellPage = 'artifacts' | 'tickets' | 'documents';

/** Counts what a project holds; a folder kodi cannot read counts as empty. */
export function projectSummary(
  slug: string,
  root: string,
  designDir: (root: string) => string,
): ShellProject {
  let artifacts = 0;
  let tickets = 0;
  let documents = 0;
  try {
    artifacts = listArtifacts(designDir(root)).length;
  } catch {
    /* no design folder */
  }
  try {
    const all = loadIndex(hldRoot(root)).all;
    tickets = all.filter((a) => a.kind === 'ticket').length;
    documents = all.length - tickets;
  } catch {
    /* no HLD folder */
  }
  return { slug, root, artifacts, tickets, documents };
}

/** Every registered project whose folder exists, by name. */
export function projectsSummary(
  registry: Record<string, string>,
  designDir: (root: string) => string,
): ShellProject[] {
  return Object.entries(registry)
    .filter(([, root]) => existsSync(root))
    .map(([slug, root]) => projectSummary(slug, root, designDir))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const svg = (body: string) =>
  `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

/** The sidebar's icons, shared with the board. */
export const SHELL_ICONS = {
  artifacts: svg(
    '<rect x="3" y="3" width="8" height="8" rx="1.5"/><circle cx="17" cy="7" r="4"/><path d="M3 21l4-7 4 7z"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  ),
  tickets: svg(
    '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  ),
  documents: svg('<path d="M5 3h9l5 5v13H5z"/><path d="M14 3v5h5"/><path d="M8 13h8M8 17h5"/>'),
  sun: svg(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  ),
  moon: svg('<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>'),
  panel: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>'),
  chevron:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
};

const PAGES: { page: ShellPage; label: string }[] = [
  { page: 'artifacts', label: 'Artifacts' },
  { page: 'tickets', label: 'Tickets' },
  { page: 'documents', label: 'Documents' },
];

/** The sidebar: the project switcher, the project's pages, and the two buttons. */
export function renderSidebar(opts: {
  projects: ShellProject[];
  /** The project shown, or none on the list of projects. */
  current?: string;
  page?: ShellPage;
  address: string;
}): string {
  const { projects, current, page, address } = opts;
  const here = projects.find((p) => p.slug === current);
  const menu = projects
    .map(
      (p) =>
        `<a href="/${encodeURIComponent(p.slug)}/documents"${p.slug === current ? ' aria-current="true"' : ''}>${esc(p.slug)}</a>`,
    )
    .join('');
  const nav = here
    ? `<nav class="kd-nav" aria-label="Project pages">${PAGES.map(
        ({ page: p, label }) =>
          `<a href="/${encodeURIComponent(here.slug)}/${p}" title="${label}"${p === page ? ' aria-current="page"' : ''}>${SHELL_ICONS[p]}<span class="kd-label">${label}</span><span class="kd-count">${here[p]}</span></a>`,
      ).join('')}</nav>`
    : '';
  return `<aside class="kd-side" aria-label="kodi">
<div class="kd-side-top"><a class="kd-logo" href="/" title="All projects" aria-label="All projects">k</a>
<details class="kd-switch"><summary aria-label="Switch project"><span class="kd-switch-name">${esc(here ? here.slug : 'Choose a project')}</span>${SHELL_ICONS.chevron}</summary>
<div class="kd-menu"><div class="kd-menu-label">Projects</div>${menu}<hr><a class="kd-all" href="/">All projects</a></div></details></div>
${nav}
<div class="kd-spacer"></div>
<button type="button" class="kd-side-btn" data-kd-theme title="Switch theme"><span class="kd-to-dark">${SHELL_ICONS.moon}<span class="kd-label">Dark theme</span></span><span class="kd-to-light">${SHELL_ICONS.sun}<span class="kd-label">Light theme</span></span></button>
<button type="button" class="kd-side-btn" data-kd-collapse title="Collapse the sidebar">${SHELL_ICONS.panel}<span class="kd-label">Collapse</span></button>
<div class="kd-served">${esc(address)}</div>
</aside>`;
}

/** The crumbs at the top of a page: `project / Page / …`, the last one not a link. */
export function renderTop(crumbs: { label: string; href?: string; mono?: boolean }[]): string {
  return `<header class="kd-top">${crumbs
    .map((c, i) => {
      const cls = c.mono ? ' kd-mono' : '';
      const item =
        i === crumbs.length - 1
          ? `<span class="kd-here${cls}">${esc(c.label)}</span>`
          : c.href
            ? `<a class="kd-crumb${cls}" href="${esc(c.href)}">${esc(c.label)}</a>`
            : `<span class="kd-crumb${cls}">${esc(c.label)}</span>`;
      return i === 0 ? item : `<span class="kd-sep">/</span>${item}`;
    })
    .join('')}</header>`;
}

/** The <head> lines every page of the server carries for the shell. */
export const SHELL_HEAD =
  '<link rel="stylesheet" href="/__kodi/shell.css"><script src="/__kodi/shell.js"></script>';
