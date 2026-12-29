// The tabs both board pages share: the tickets of a project and its documents. Plain
// links, so each page is a full server render of its own model.

const PAGES = [
  { page: 'tickets', label: 'Tickets' },
  { page: 'documents', label: 'Documents' },
] as const;

export type BoardPage = (typeof PAGES)[number]['page'];

export function Nav({ project, current }: { project: string; current: BoardPage }) {
  return (
    <nav aria-label="Project pages" className="flex items-center gap-3 px-3 pt-3">
      <span className="font-mono text-sm opacity-70">{project}</span>
      <div role="tablist" className="tabs tabs-border tabs-sm">
        {PAGES.map(({ page, label }) => (
          <a
            key={page}
            role="tab"
            href={`/${encodeURIComponent(project)}/${page}`}
            aria-selected={page === current}
            aria-current={page === current ? 'page' : undefined}
            className={`tab ${page === current ? 'tab-active' : ''}`}
          >
            {label}
          </a>
        ))}
      </div>
    </nav>
  );
}

/** What could not be read, said once above the page. Absent when there is nothing to say. */
export function LoadError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <div role="alert" className="alert alert-warning mx-3 mt-3 text-sm">
      <span className="break-words">{error}</span>
    </div>
  );
}
