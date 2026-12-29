import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  renderSidebar,
  renderTop,
  SHELL_HEAD,
  type ShellPage,
  type ShellProject,
} from './shell.js';

/**
 * The design folder (`paths.design`) as `kodi artifacts` sees it: one artifact per
 * `<slug>/` folder, described by its row in the folder's `README.md` — the table
 * `/kodi-design` writes (`| directory | artifact | version | status |`) and the section
 * below it holding the owner's words. Read-only: nothing here writes to the folder.
 */

export type ArtifactStatus = 'Approved' | 'Draft' | 'Unlisted';

/** What opening an artifact opens: a file in its folder, a link, or the folder itself. */
export type ArtifactEntry =
  | { kind: 'canvas' | 'html' | 'image'; file: string }
  | { kind: 'link'; url: string }
  | { kind: 'none' };

export interface Artifact {
  slug: string;
  status: ArtifactStatus;
  /** `YYYY-MM-DD` from the README row; for an unlisted folder, its newest file's day. */
  date?: string;
  /** Who approved it, from "Approved 2026-12-02 by <who>". */
  approver?: string;
  version?: string;
  /** The original, when its README row links it (a Claude Design canvas, a Figma file). */
  link?: string;
  /** The first line of the owner's verbatim words in the artifact's README section. */
  story?: string;
  entry: ArtifactEntry;
  /** Files in the folder, recursively. */
  files: number;
  /** The newest file's day, when it is after the row's date. */
  staleSince?: string;
}

interface ReadmeRow {
  artifact: string;
  version?: string;
  status: 'Approved' | 'Draft';
  date?: string;
  approver?: string;
}

const IMAGE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;
/** A canvas snapshot (`*.dc.html`) needs its canvas runtime, so it never previews alone. */
const HTML = /(?<!\.dc)\.html?$/i;
const DATE = /\d{4}-\d{2}-\d{2}/;

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/** The slug a row's directory cell names: `` `pr-edit-links/` `` → `pr-edit-links`. */
function slugOf(cell: string): string {
  return cell
    .replace(/^\[?`?/, '')
    .replace(/`?\]?(\(.*\))?$/, '')
    .replace(/\/+$/, '');
}

/** The rows of the README table, keyed by slug, and each artifact's story line. */
export function parseDesignReadme(md: string): {
  rows: Map<string, ReadmeRow>;
  stories: Map<string, string>;
} {
  const rows = new Map<string, ReadmeRow>();
  const stories = new Map<string, string>();
  const lines = md.split('\n');

  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const [dir, artifact = '', version = '', status = ''] = cells(line);
    const slug = slugOf(dir);
    const state = /\bapproved\b/i.test(status)
      ? 'Approved'
      : /\bdraft\b/i.test(status)
        ? 'Draft'
        : undefined;
    if (!slug || !state || /^-+$/.test(slug)) continue;
    rows.set(slug, {
      artifact,
      version:
        version && version !== '—' && version !== '-' ? version.replace(/`/g, '') : undefined,
      status: state,
      date: DATE.exec(status)?.[0],
      approver: /\bby\s+(.+)$/i.exec(status)?.[1].trim(),
    });
  }

  // A section is a heading naming the slug; its story is its first quoted line.
  let current: string | undefined;
  for (const line of lines) {
    const heading = /^#{2,4}\s+(.*)$/.exec(line);
    if (heading) {
      current = [...rows.keys()].find((s) => slugOf(heading[1].trim()).includes(s));
      continue;
    }
    if (!current || stories.has(current)) continue;
    const quote = /^>\s*(.+)$/.exec(line.trim());
    const inline = /"([^"]{8,})"/.exec(line);
    const text = quote?.[1] ?? inline?.[1];
    if (text) stories.set(current, text.replace(/^"|"$/g, '').trim());
  }
  return { rows, stories };
}

/** Every file under `dir`, relative to it, sorted; dotfiles skipped. */
function walk(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue;
    const rel = prefix ? `${prefix}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...walk(join(dir, d.name), rel));
    else if (d.isFile()) out.push(rel);
  }
  return out.sort();
}

function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const URL_IN_CELL = /https?:\/\/[^\s)>\]`|,]+/;

/**
 * What opening the artifact opens: a saved Claude Design canvas (a `canvas.json` beside
 * its `*.dc.html` artboards), else the file its README row names, else `index.html`,
 * else its first HTML page, else its first image, else the link in its row, else the
 * folder.
 */
export function resolveEntry(files: string[], rowArtifact = ''): ArtifactEntry {
  const canvas = files.find((f) => {
    if (!/(^|\/)canvas\.json$/.test(f)) return false;
    const dir = f.slice(0, -'canvas.json'.length);
    return files.some((g) => g.startsWith(dir) && g.endsWith('.dc.html'));
  });
  if (canvas) return { kind: 'canvas', file: canvas };
  const named = files.find((f) => rowArtifact.includes(f) || rowArtifact.includes(`/${f}`));
  if (named && HTML.test(named)) return { kind: 'html', file: named };
  if (named && IMAGE.test(named)) return { kind: 'image', file: named };
  const html = files.find((f) => f === 'index.html') ?? files.find((f) => HTML.test(f));
  if (html) return { kind: 'html', file: html };
  const image = files.find((f) => IMAGE.test(f));
  if (image) return { kind: 'image', file: image };
  const url = URL_IN_CELL.exec(rowArtifact)?.[0];
  if (url) return { kind: 'link', url };
  return { kind: 'none' };
}

/**
 * The artifacts in `designDir`: listed ones newest first, then the folders the README
 * does not list, by name. A missing folder is an empty list.
 */
export function listArtifacts(designDir: string): Artifact[] {
  if (!existsSync(designDir)) return [];
  const readme = join(designDir, 'README.md');
  const { rows, stories } = existsSync(readme)
    ? parseDesignReadme(readFileSync(readme, 'utf-8'))
    : { rows: new Map<string, ReadmeRow>(), stories: new Map<string, string>() };

  const out: Artifact[] = [];
  for (const d of readdirSync(designDir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const dir = join(designDir, d.name);
    const files = walk(dir);
    const newest = files.reduce((m, f) => Math.max(m, statSync(join(dir, f)).mtimeMs), 0);
    const newestDay = newest ? localDay(newest) : undefined;
    const row = rows.get(d.name);
    out.push({
      slug: d.name,
      status: row?.status ?? 'Unlisted',
      date: row ? row.date : newestDay,
      approver: row?.approver,
      version: row?.version,
      link: row ? URL_IN_CELL.exec(row.artifact)?.[0] : undefined,
      story: stories.get(d.name),
      entry: resolveEntry(files, row?.artifact),
      files: files.length,
      staleSince: row?.date && newestDay && newestDay > row.date ? newestDay : undefined,
    });
  }
  const listed = out.filter((a) => a.status !== 'Unlisted');
  const unlisted = out.filter((a) => a.status === 'Unlisted');
  listed.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || a.slug.localeCompare(b.slug));
  unlisted.sort((a, b) => a.slug.localeCompare(b.slug));
  return [...listed, ...unlisted];
}

/** A project's gallery path on the kodi server: `/<project>/artifacts`. */
export function galleryPath(project: string): string {
  return `/${encodeURIComponent(project)}/artifacts`;
}

/** A project's board on the kodi server: `/<project>/tickets`. */
export function ticketsPath(project: string): string {
  return `/${encodeURIComponent(project)}/tickets`;
}

/** A project's planning documents on the kodi server: `/<project>/documents`. */
export function documentsPath(project: string): string {
  return `/${encodeURIComponent(project)}/documents`;
}

/** The path that opens one artifact: `/<project>/artifacts/<slug>/`. */
export function artifactPath(project: string, slug: string): string {
  return `${galleryPath(project)}/${encodeURIComponent(slug)}/`;
}

/** Where a gallery card links to: its link, or the artifact's own path. */
export function entryHref(project: string, a: Artifact): string {
  return a.entry.kind === 'link' ? a.entry.url : artifactPath(project, a.slug);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2026-12-02` → `2 Dec 2026`. */
export function humanDate(day: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ICON = {
  search:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  link: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  none: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/><path d="M9.5 13.5l5 5M14.5 13.5l-5 5"/></svg>',
  clock:
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  empty:
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/></svg>',
};

function thumb(project: string, a: Artifact): string {
  const e = a.entry;
  let inner: string;
  if (e.kind === 'canvas') {
    // The canvas itself, fitted, without its toolbar.
    inner = `<iframe src="${esc(artifactPath(project, a.slug))}?embed=1" loading="lazy" sandbox="allow-scripts" tabindex="-1" aria-hidden="true" scrolling="no"></iframe>`;
  } else if (e.kind === 'html') {
    // Live: the page itself at desktop width, scaled to the card. The sandbox without
    // allow-same-origin gives it an opaque origin, so it can't reach the gallery.
    inner = `<iframe src="${esc(artifactPath(project, a.slug))}" loading="lazy" sandbox="allow-scripts" tabindex="-1" aria-hidden="true" scrolling="no"></iframe>`;
  } else if (e.kind === 'image') {
    inner = `<img src="${esc(artifactPath(project, a.slug))}" alt="" loading="lazy">`;
  } else if (e.kind === 'link') {
    inner = `<div class="ph">${ICON.link}<div>Canvas link · opens in a new tab</div></div>`;
  } else {
    inner = `<div class="ph dashed">${ICON.none}<div>No previewable file</div><div class="sub">Opens the folder</div></div>`;
  }
  const stale = a.staleSince
    ? `<div class="stale">${ICON.clock} Stale · edited ${esc(humanDate(a.staleSince).replace(/ \d{4}$/, ''))}</div>`
    : '';
  return `<div class="thumb">${inner}${stale}</div>`;
}

function card(project: string, a: Artifact, designRel: string): string {
  const story = a.story ?? (a.status === 'Unlisted' ? `No row in ${designRel}/README.md yet.` : '');
  const when =
    a.status === 'Unlisted' && a.date
      ? `changed ${humanDate(a.date)}`
      : [humanDate(a.date), a.approver].filter(Boolean).join(' · ');
  const entry =
    a.entry.kind === 'canvas'
      ? 'canvas'
      : a.entry.kind === 'html' || a.entry.kind === 'image'
        ? a.entry.file
        : a.entry.kind === 'link'
          ? 'canvas link'
          : '—';
  const meta = [
    when,
    `<span class="mono">${esc(entry)}</span>`,
    `${a.files} file${a.files === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .map((m) => (m.startsWith('<span') ? m : esc(m)))
    .join('<span>·</span>');
  const search = `${a.slug} ${a.story ?? ''}`.toLowerCase();
  return `<a class="card" href="${esc(entryHref(project, a))}"${a.entry.kind === 'link' ? ' target="_blank" rel="noopener"' : ''} data-status="${a.status}" data-search="${esc(search)}">
${thumb(project, a)}
<div class="body">
  <div class="row"><div class="slug mono">${esc(a.slug)}/</div><span class="kd-status" data-status="${a.status}">${a.status}</span></div>
  <div class="story">${esc(story)}</div>
  <div class="meta">${meta}</div>
</div>
</a>`;
}

const CSS = `
*{box-sizing:border-box}
body{margin:0}
a{color:var(--kd-accent-fg)}
.mono{font-family:var(--kd-mono)}
.page{padding:24px 28px 40px;display:flex;flex-direction:column;gap:16px}
.page.narrow{max-width:980px}
.head{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.head h1{margin:0;font-size:18px;font-weight:600}
.head .where{font-size:12px;color:var(--kd-muted)}
.head .grow{flex:1 1 auto}
.search{flex:0 1 260px;display:flex;align-items:center;gap:6px;padding:0 10px;height:30px;border-radius:7px;border:1px solid var(--kd-line);background:var(--kd-panel);color:var(--kd-faint)}
.search input{flex:1;min-width:0;border:0;outline:none;background:transparent;color:var(--kd-fg);font:inherit}
.chips{display:flex;gap:2px;padding:2px;border:1px solid var(--kd-line);border-radius:8px;background:var(--kd-panel)}
.chip{height:24px;padding:0 10px;border-radius:6px;font:inherit;font-size:12px;cursor:pointer;border:0;background:transparent;color:var(--kd-fg)}
.chip span{color:var(--kd-muted);margin-left:4px}
.chip[aria-pressed=true]{background:var(--kd-hover);font-weight:600}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
.card{display:flex;flex-direction:column;border-radius:10px;border:1px solid var(--kd-line);background:var(--kd-panel);overflow:hidden;color:inherit;text-decoration:none;transition:border-color .15s}
.card:hover,.card:focus-visible{border-color:var(--kd-faint);outline:none}
.thumb{position:relative;aspect-ratio:16/10;background:var(--kd-code);border-bottom:1px solid var(--kd-line);overflow:hidden}
.thumb iframe{position:absolute;top:0;left:0;width:1280px;height:800px;border:0;transform-origin:0 0;transform:scale(var(--s,.25));pointer-events:none;background:#fff}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.ph{position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;color:var(--kd-muted);font-size:12px;text-align:center;padding:8px}
.ph.dashed{inset:12px;border:1.5px dashed var(--kd-line);border-radius:8px}
.ph .sub{font-size:11px;opacity:.8}
.stale{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:var(--kd-warn-bg);color:var(--kd-warn-fg);border:1px solid var(--kd-warn-line);font-size:11px;font-weight:600}
.body{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.slug{font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.story{color:var(--kd-muted);font-size:12px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:1.45em}
.meta{display:flex;flex-wrap:wrap;gap:4px 8px;font-size:11px;color:var(--kd-faint)}
.none,.empty{padding:40px 24px;border:1px dashed var(--kd-line);border-radius:10px;text-align:center;color:var(--kd-muted);display:flex;flex-direction:column;gap:8px;align-items:center}
.none b{font-size:14px;color:var(--kd-fg)}
.none button{margin-top:8px;padding:6px 12px;border-radius:7px;border:1px solid var(--kd-line);background:var(--kd-panel);color:var(--kd-fg);font:inherit;cursor:pointer}
.empty{max-width:560px;margin:40px auto 0;background:var(--kd-panel)}
.empty .icon{width:48px;height:48px;border-radius:12px;background:var(--kd-accent-soft);color:var(--kd-accent-fg);display:flex;align-items:center;justify-content:center}
.empty h2{margin:0;font-size:16px;font-weight:600;color:var(--kd-fg)}
.empty p{margin:0;line-height:1.5}
.empty code{margin-top:4px;padding:6px 10px;border-radius:6px;background:var(--kd-code);border:1px solid var(--kd-line);color:var(--kd-fg);font-size:12px}
[hidden]{display:none!important}
.list{border:1px solid var(--kd-line);border-radius:10px;background:var(--kd-panel);overflow:hidden}
.project{display:flex;flex-wrap:wrap;align-items:center;gap:16px;padding:14px 16px;border-bottom:1px solid var(--kd-line)}
.project:last-child{border-bottom:0}
.project .who{flex:1 1 260px;min-width:0}
.project .name{font-weight:600;font-size:14px}
.project .path{font-size:12px;color:var(--kd-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.links{display:flex;flex-wrap:wrap;gap:6px}
.links a{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:7px;border:1px solid var(--kd-line);color:var(--kd-fg);text-decoration:none;font-size:12px}
.links a:hover{background:var(--kd-hover)}
.links a span{color:var(--kd-muted)}
@media (max-width:600px){.page{padding:16px}}
`;

const SCRIPT = `
const scale=()=>document.querySelectorAll('.thumb').forEach(t=>t.style.setProperty('--s',t.clientWidth/1280));
new ResizeObserver(scale).observe(document.body);scale();
const q=document.getElementById('q'),chips=[...document.querySelectorAll('.chip')],cards=[...document.querySelectorAll('.card')];
const grid=document.querySelector('.grid'),none=document.querySelector('.none');let status='All';
function apply(){const s=q.value.trim().toLowerCase();let n=0;
for(const c of cards){const show=(status==='All'||c.dataset.status===status)&&(!s||c.dataset.search.includes(s));c.hidden=!show;if(show)n++;}
grid.hidden=n===0;none.hidden=n!==0;chips.forEach(c=>c.setAttribute('aria-pressed',String(c.dataset.status===status)));}
q.addEventListener('input',apply);chips.forEach(c=>c.addEventListener('click',()=>{status=c.dataset.status;apply();}));
document.querySelector('.none button').addEventListener('click',()=>{q.value='';status='All';apply();});
`;

/** A page of the server, inside the shell: the sidebar, the crumbs, the page itself. */
function page(
  title: string,
  body: string,
  opts: {
    css?: string;
    bodyClass?: string;
    shell?: { projects: ShellProject[]; current?: string; page?: ShellPage; address: string };
  } = {},
): string {
  const { css = CSS, bodyClass = '', shell } = opts;
  const content = shell
    ? `<div class="kd-app">${renderSidebar(shell)}<main class="kd-main">${body}</main></div>`
    : body;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>${esc(title)}</title>${SHELL_HEAD}<style>${css}</style></head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>${content}</body></html>`;
}

/** The gallery page of one project: every artifact as a card with a live miniature. */
export function renderGallery(
  artifacts: Artifact[],
  opts: { project: string; designRel: string; address: string; projects?: ShellProject[] },
): string {
  const { project, designRel, address, projects = [] } = opts;
  const top = renderTop([{ label: project, href: documentsPath(project) }, { label: 'Artifacts' }]);

  let main: string;
  if (artifacts.length === 0) {
    main = `<div class="empty"><div class="icon">${ICON.empty}</div><h2>No artifacts yet</h2>
<p>The design folder <span class="mono">${esc(designRel)}/</span> has no artifact folders. Design a feature first, and its approved artifact shows up here.</p>
<code class="mono">/kodi-design &lt;user story&gt;</code>
<p style="font-size:12px">A different folder? Set <span class="mono">paths.design</span> in .claude/kodi-dev.yaml, or run kodi init.</p></div>`;
  } else {
    const chips = (['All', 'Approved', 'Draft', 'Unlisted'] as const)
      .map((s) => {
        const n = artifacts.filter((a) => s === 'All' || a.status === s).length;
        return `<button class="chip" data-status="${s}" aria-pressed="${s === 'All'}">${s}<span>${n}</span></button>`;
      })
      .join('');
    main = `<div class="head"><h1>Artifacts</h1><span class="where mono">${esc(designRel)}</span><span class="grow"></span>
<label class="search">${ICON.search}<input id="q" type="search" placeholder="Search by name or story" autocomplete="off"></label>
<div class="chips">${chips}</div></div>
<div class="grid">${artifacts.map((a) => card(project, a, designRel)).join('\n')}</div>
<div class="none" hidden><b>No artifact matches this search</b><div>Clear the search or pick All to see every artifact again.</div><button type="button">Clear filters</button></div>
<script>${SCRIPT}</script>`;
  }
  return page(`${project} · Artifacts · kodi`, `${top}<section class="page">${main}</section>`, {
    shell: { projects, current: project, page: 'artifacts', address },
  });
}

/** The server's home: every project kodi knows, with what each holds. */
export function renderProjects(projects: ShellProject[], address: string): string {
  const n = `${projects.length} project${projects.length === 1 ? '' : 's'} registered on this kodi server`;
  const rows = projects
    .map(
      (p) => `<div class="project">
<div class="who"><div class="name">${esc(p.slug)}</div><div class="path mono">${esc(p.root)}</div></div>
<div class="links"><a href="${esc(galleryPath(p.slug))}">Artifacts <span>${p.artifacts}</span></a><a href="${esc(ticketsPath(p.slug))}">Tickets <span>${p.tickets}</span></a><a href="${esc(documentsPath(p.slug))}">Documents <span>${p.documents}</span></a></div></div>`,
    )
    .join('\n');
  const main = projects.length
    ? `<div class="head"><h1>Projects</h1><span class="where">${n}</span></div><div class="list">${rows}</div>`
    : `<div class="empty"><div class="icon">${ICON.empty}</div><h2>No projects yet</h2>
<p>Run <span class="mono">kodi artifacts</span> in a project and it shows up here.</p></div>`;
  return page(
    'kodi',
    `${renderTop([{ label: 'kodi' }, { label: 'All projects' }])}<section class="page narrow">${main}</section>`,
    {
      shell: { projects, address },
    },
  );
}

const VIEWER_CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden}
.embed{background:var(--kd-bg);color:var(--kd-fg);font:13px/1.45 var(--kd-sans)}
.mono{font-family:var(--kd-mono)}
.bar{flex:0 0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 16px;border-bottom:1px solid var(--kd-line);background:var(--kd-panel)}
.bar .grow{flex:1 1 auto}
.bar .help{color:var(--kd-faint);font-size:12px}
.tools{display:flex;align-items:center;gap:6px}
.tools button,.tools a.btn,.tab,.back{height:28px;min-width:28px;padding:0 10px;border-radius:6px;border:1px solid var(--kd-line);background:transparent;color:var(--kd-fg);font:inherit;font-size:12px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.tools button:hover,.tab:hover,.back:hover{background:var(--kd-hover)}
.tools a.btn.primary{background:var(--kd-fg);border-color:var(--kd-fg);color:var(--kd-bg)}
.page-pick{display:inline-flex;align-items:center;gap:6px;color:var(--kd-muted);font-size:12px}
.page-pick[hidden]{display:none}
.page-pick select{height:28px;max-width:220px;padding:0 8px;border-radius:6px;border:1px solid var(--kd-line);background:var(--kd-panel);color:var(--kd-fg);font:inherit;font-size:12px;cursor:pointer}
.stage{position:relative;flex:1 1 auto;min-height:0}
#viewport{position:absolute;inset:0;overflow:hidden;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;background-color:var(--kd-bg);
background-image:radial-gradient(var(--kd-dot) 1px,transparent 1px)}
.embed #viewport{position:fixed}
#world{position:absolute;top:0;left:0;transform-origin:0 0}
.board{position:absolute;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12),0 8px 24px rgba(0,0,0,.06)}
.board iframe{display:block;border:0;background:#fff;pointer-events:none}
.strip{position:absolute;left:0;bottom:100%;width:calc(100% / var(--inv,1));transform:scale(var(--inv,1));transform-origin:bottom left;
display:flex;align-items:center;gap:6px;padding:0 0 6px;font-size:12px;color:var(--kd-muted);white-space:nowrap}
.strip-name{overflow:hidden;text-overflow:ellipsis}
.strip-tag{font-size:10px;padding:1px 6px;border-radius:999px;background:var(--kd-accent);color:#fff}
.strip-open{margin-left:auto;border:0;background:none;color:var(--kd-accent-fg);font:inherit;font-size:12px;cursor:pointer;padding:0;opacity:0}
.board:hover .strip-open,.strip-open:focus{opacity:1}
.board.no-tag .strip-tag,.board.no-tag .strip-open{display:none}
.board.no-strip .strip{display:none}
.panning #viewport{cursor:grabbing}
.note-title{position:absolute;width:max-content;font-size:72px;font-weight:700;line-height:1.1;white-space:pre-wrap;color:var(--kd-fg)}
.note-sticky{position:absolute;padding:16px;font-size:16px;line-height:1.45;white-space:pre-wrap;color:#18181b;box-shadow:0 2px 6px rgba(0,0,0,.12);border-radius:2px}
.note-shape{position:absolute;border:2px solid var(--kd-muted);padding:8px;white-space:pre-wrap}
.note-oval{border-radius:50%}
.note-section{border-style:dashed;border-radius:12px}
.hint{position:absolute;left:16px;bottom:14px;font-size:12px;color:var(--kd-muted);background:var(--kd-panel);border:1px solid var(--kd-line);border-radius:7px;padding:5px 10px;pointer-events:none}
#focus{position:fixed;inset:0;z-index:50;background:var(--kd-bg);color:var(--kd-fg);display:flex;flex-direction:column;font:13px/1.45 var(--kd-sans)}
#focus[hidden]{display:none}
.focus-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--kd-panel);border-bottom:1px solid var(--kd-line)}
.focus-bar b{flex:1;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.focus-bar .help{color:var(--kd-muted);font-size:12px}
#focus-stage{flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden}
#focus-stage iframe{border:0;background:#fff;flex-shrink:0;transform-origin:center;box-shadow:0 8px 32px rgba(0,0,0,.15)}
#focus-stage.fill iframe{width:100%;height:100%;transform:none;box-shadow:none}
@media (max-width:700px){.hint,.bar .help{display:none}}
`;

/** A saved Claude Design canvas, laid out as it was made: artboards, notes and pages. */
export function renderCanvasViewer(opts: {
  canvas: unknown;
  /** The canvas folder's URL, with its trailing slash: artboards load relative to it. */
  base: string;
  project: string;
  artifact: Artifact;
  embed: boolean;
  projects?: ShellProject[];
  address?: string;
}): string {
  const { canvas, base, project, artifact: a, embed, projects = [], address = '' } = opts;
  const title =
    (canvas &&
    typeof canvas === 'object' &&
    typeof (canvas as { title?: unknown }).title === 'string'
      ? (canvas as { title: string }).title
      : '') || a.slug;
  const data = JSON.stringify({ canvas, base, embed }).replace(/</g, '\\u003c');
  const viewport = `<div id="viewport"><div id="world"></div></div>
<script type="application/json" id="kodi-canvas">${data}</script>
<script src="/__kodi/canvas/viewer.js"></script>`;
  if (embed) {
    return page(`${title} · ${project} · kodi`, viewport, { css: VIEWER_CSS, bodyClass: 'embed' });
  }
  const original = a.link
    ? `<a class="btn primary" href="${esc(a.link)}" target="_blank" rel="noopener">Open original ↗</a>`
    : '';
  const body = `${renderTop([
    { label: project, href: documentsPath(project) },
    { label: 'Artifacts', href: galleryPath(project) },
    { label: a.slug, mono: true },
  ])}
<div class="bar"><a class="back" href="${esc(galleryPath(project))}">← Artifacts</a>
<span class="kd-status" data-status="${a.status}">${a.status}</span><span class="help">${esc(title)}${a.version ? ` · ${esc(a.version)}` : ''}</span><span class="grow"></span>
<label class="page-pick" hidden>Page <select id="page-select" aria-label="Page"></select></label>
<div class="tools"><button id="zoom-out" type="button" aria-label="Zoom out">−</button><button id="zoom" type="button" title="100%">100%</button>
<button id="zoom-in" type="button" aria-label="Zoom in">+</button><button id="fit" type="button">Fit</button>${original}</div></div>
<div class="stage">${viewport}<div class="hint">Drag to pan · ⌘ + wheel to zoom · double-click a frame to open it</div></div>
<div id="focus" hidden><div class="focus-bar"><button id="focus-close" type="button" class="tab">← Canvas</button><b id="focus-name"></b>
<span id="focus-count" class="help"></span><button id="focus-prev" type="button" class="tab" aria-label="Previous artboard">←</button>
<button id="focus-next" type="button" class="tab" aria-label="Next artboard">→</button></div><div id="focus-stage"></div></div>`;
  return page(`${title} · ${project} · kodi`, body, {
    css: VIEWER_CSS,
    shell: { projects, current: project, page: 'artifacts', address },
  });
}
