// Shell — what every board page sits in: the project's sidebar and the crumbs above the
// page. The same markup as the kodi server's own pages, so the server's shell.css styles
// both and its shell.js runs the theme and collapse buttons. Plain links: each page is
// a full server render of its own model.

import type { ReactNode } from 'react';
import type { ShellModel } from '@/lib/tickets/types';

export type ShellPage = 'artifacts' | 'tickets' | 'documents';

const PAGES: { page: ShellPage; label: string }[] = [
  { page: 'artifacts', label: 'Artifacts' },
  { page: 'tickets', label: 'Tickets' },
  { page: 'documents', label: 'Documents' },
];

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const ICONS: Record<ShellPage | 'sun' | 'moon' | 'panel', ReactNode> = {
  artifacts: (
    <Icon>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <circle cx="17" cy="7" r="4" />
      <path d="M3 21l4-7 4 7z" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </Icon>
  ),
  tickets: (
    <Icon>
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="10" rx="1.5" />
      <rect x="17" y="4" width="4" height="13" rx="1.5" />
    </Icon>
  ),
  documents: (
    <Icon>
      <path d="M5 3h9l5 5v13H5z" />
      <path d="M14 3v5h5" />
      <path d="M8 13h8M8 17h5" />
    </Icon>
  ),
  sun: (
    <Icon>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </Icon>
  ),
  moon: (
    <Icon>
      <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />
    </Icon>
  ),
  panel: (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </Icon>
  ),
};

const href = (project: string, page: ShellPage) => `/${encodeURIComponent(project)}/${page}`;

export function Sidebar({
  shell,
  project,
  page,
}: {
  shell: ShellModel;
  project: string;
  page: ShellPage;
}) {
  const here = shell.projects.find((p) => p.slug === project);
  return (
    <aside className="kd-side" aria-label="kodi">
      <div className="kd-side-top">
        <a className="kd-logo" href="/" title="All projects" aria-label="All projects">
          k
        </a>
        <details className="kd-switch">
          <summary aria-label="Switch project">
            <span className="kd-switch-name">{project}</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M7 10l5 5 5-5" />
            </svg>
          </summary>
          <div className="kd-menu">
            <div className="kd-menu-label">Projects</div>
            {shell.projects.map((p) => (
              <a
                key={p.slug}
                href={href(p.slug, 'documents')}
                aria-current={p.slug === project ? 'true' : undefined}
              >
                {p.slug}
              </a>
            ))}
            <hr />
            <a className="kd-all" href="/">
              All projects
            </a>
          </div>
        </details>
      </div>
      <nav className="kd-nav" aria-label="Project pages">
        {PAGES.map(({ page: p, label }) => (
          <a
            key={p}
            href={href(project, p)}
            title={label}
            aria-current={p === page ? 'page' : undefined}
          >
            {ICONS[p]}
            <span className="kd-label">{label}</span>
            {here && <span className="kd-count">{here[p]}</span>}
          </a>
        ))}
      </nav>
      <div className="kd-spacer" />
      <button type="button" className="kd-side-btn" data-kd-theme title="Switch theme">
        <span className="kd-to-dark">
          {ICONS.moon}
          <span className="kd-label">Dark theme</span>
        </span>
        <span className="kd-to-light">
          {ICONS.sun}
          <span className="kd-label">Light theme</span>
        </span>
      </button>
      <button type="button" className="kd-side-btn" data-kd-collapse title="Collapse the sidebar">
        {ICONS.panel}
        <span className="kd-label">Collapse</span>
      </button>
      {shell.address && <div className="kd-served">{shell.address}</div>}
    </aside>
  );
}

/** The crumbs above a page: `project / Page`. */
export function Top({ project, label }: { project: string; label: string }) {
  return (
    <header className="kd-top">
      <a className="kd-crumb" href={href(project, 'documents')}>
        {project}
      </a>
      <span className="kd-sep">/</span>
      <span className="kd-here">{label}</span>
    </header>
  );
}

/** A board page in the shell: the sidebar, the crumbs, and the page. */
export function Shell({
  shell,
  project,
  page,
  label,
  children,
}: {
  shell: ShellModel;
  project: string;
  page: ShellPage;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="kd-app">
      <Sidebar shell={shell} project={project} page={page} />
      <div className="kd-main">
        <Top project={project} label={label} />
        {children}
      </div>
    </div>
  );
}
