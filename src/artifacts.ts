import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
  <div class="row"><div class="slug mono">${esc(a.slug)}/</div><span class="badge ${a.status.toLowerCase()}">${a.status}</span></div>
  <div class="story">${esc(story)}</div>
  <div class="meta">${meta}</div>
</div>
</a>`;
}

const CSS = `
:root{--bg:#f8f8f8;--bar:#fff;--card:#fff;--thumb:#eeeeef;--fg:#18181b;--muted:#6b6b76;--line:#e4e4e7;--primary:#422ad5;--success:#00a96e;
--ok-bg:#dcf5ea;--ok-fg:#006b45;--warn-bg:#fff4d1;--warn-fg:#8a5b00;--code-bg:#18181b;--code-fg:#f4f4f5;--soft:#ecebfd}
@media (prefers-color-scheme: dark){:root{--bg:#1d232a;--bar:#191e24;--card:#191e24;--thumb:#15191e;--fg:#ecf9ff;--muted:#9aa7b4;--line:#2e3640;--primary:#605dff;--success:#00d390;
--ok-bg:rgba(0,211,144,.16);--ok-fg:#00d390;--warn-bg:rgba(252,183,0,.16);--warn-fg:#fcb700;--code-bg:#0f1216;--code-fg:#ecf9ff;--soft:rgba(96,93,255,.18)}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
header{display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between;padding:20px 32px;border-bottom:1px solid var(--line);background:var(--bar)}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.back{color:var(--muted);margin-right:12px}.back:hover{color:var(--primary)}
.logo{text-decoration:none;width:32px;height:32px;border-radius:8px;background:var(--primary);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}
h1{margin:0;font-size:18px;font-weight:650}
.where{font-size:12px;color:var(--muted)}
.served{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--success)}
.tools{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:20px 32px 4px}
.search{flex:1 1 280px;max-width:420px;display:flex;align-items:center;gap:8px;padding:0 12px;height:38px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--muted)}
.search input{flex:1;min-width:0;border:0;outline:none;background:transparent;color:var(--fg);font:inherit}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{height:32px;padding:0 12px;border-radius:999px;font:inherit;font-size:13px;cursor:pointer;border:1px solid var(--line);background:var(--card);color:var(--fg)}
.chip span{opacity:.6;margin-left:4px}
.chip[aria-pressed=true]{border-color:var(--primary);background:var(--primary);color:#fff}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px;padding:20px 32px 40px}
.card{display:flex;flex-direction:column;border-radius:12px;border:1px solid var(--line);background:var(--card);overflow:hidden;color:inherit;text-decoration:none;box-shadow:0 1px 2px rgba(0,0,0,.04);transition:border-color .15s,box-shadow .15s}
.card:hover,.card:focus-visible{border-color:var(--primary);box-shadow:0 4px 16px rgba(0,0,0,.08);outline:none}
.thumb{position:relative;aspect-ratio:16/10;background:var(--thumb);border-bottom:1px solid var(--line);overflow:hidden}
.thumb iframe{position:absolute;top:0;left:0;width:1280px;height:800px;border:0;transform-origin:0 0;transform:scale(var(--s,.25));pointer-events:none;background:#fff}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.ph{position:absolute;inset:0;display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;color:var(--muted);font-size:12px;text-align:center;padding:8px}
.ph.dashed{inset:12px;border:1.5px dashed var(--line);border-radius:8px}
.ph .sub{font-size:11px;opacity:.8}
.stale{position:absolute;top:8px;right:8px;display:flex;align-items:center;gap:4px;padding:3px 8px;border-radius:999px;background:var(--warn-bg);color:var(--warn-fg);font-size:11px;font-weight:600}
.body{display:flex;flex-direction:column;gap:6px;padding:12px 14px 14px}
.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.slug{font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;border:1px solid transparent}
.badge.approved{background:var(--ok-bg);color:var(--ok-fg)}
.badge.draft{background:var(--warn-bg);color:var(--warn-fg)}
.badge.unlisted{border-color:var(--line);color:var(--muted)}
.story{color:var(--muted);font-size:13px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:1.4em}
.meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:12px;color:var(--muted);margin-top:2px}
.none,.empty{margin:40px 32px;padding:48px 24px;border:1.5px dashed var(--line);border-radius:12px;text-align:center;color:var(--muted);display:flex;flex-direction:column;gap:8px;align-items:center}
.none b{font-size:15px;color:var(--fg)}
.none button{margin-top:8px;padding:8px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:inherit;cursor:pointer}
.empty{max-width:560px;margin:64px auto 0;background:var(--card);border-radius:16px;border-color:var(--line)}
.empty .icon{width:56px;height:56px;border-radius:14px;background:var(--soft);color:var(--primary);display:flex;align-items:center;justify-content:center}
.empty h2{margin:0;font-size:20px;font-weight:650;color:var(--fg)}
.empty p{margin:0;line-height:1.5}
.empty code{margin-top:8px;padding:10px 14px;border-radius:8px;background:var(--code-bg);color:var(--code-fg);font-size:13px}
[hidden]{display:none!important}
.projects .meta{word-break:break-all}
.links{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
.links a{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--line);color:var(--fg);text-decoration:none;font-size:13px}
.links a:hover{border-color:var(--primary);color:var(--primary)}
.links a span{color:var(--muted);font-size:12px}
@media (max-width:600px){header,.tools,.grid{padding-left:16px;padding-right:16px}}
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

/** The gallery page: every artifact as a card with a live miniature. */
function page(title: string, body: string, css = CSS, bodyClass = ''): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>${esc(title)}</title><style>${css}</style></head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>${body}</body></html>`;
}

function header(
  title: string,
  where: string,
  address: string,
  back = false,
  tickets?: string,
): string {
  const up =
    (tickets ? `<a class="back" href="${esc(tickets)}">Tickets</a>` : '') +
    (back ? `<a class="back" href="/">All projects</a>` : '');
  return `<header>
<div class="brand"><a class="logo" href="/" aria-label="All projects">k</a><div><h1>${esc(title)}</h1>
<div class="where mono">${where}</div></div></div>
<div class="served">${up}<span class="dot"></span><span>kodi server · ${esc(address)}</span></div>
</header>`;
}

/** The gallery page of one project: every artifact as a card with a live miniature. */
export function renderGallery(
  artifacts: Artifact[],
  opts: { project: string; designRel: string; address: string; tickets?: boolean },
): string {
  const { project, designRel, address, tickets } = opts;
  const count = `${artifacts.length} artifact${artifacts.length === 1 ? '' : 's'}`;
  const top = header(
    `${project} · Artifacts`,
    `${esc(designRel)} · ${count} · from paths.design in .claude/kodi-dev.yaml`,
    address,
    true,
    tickets ? ticketsPath(project) : undefined,
  );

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
    main = `<div class="tools"><label class="search">${ICON.search}<input id="q" type="search" placeholder="Search by name or story" autocomplete="off"></label>
<div class="chips">${chips}</div></div>
<div class="grid">${artifacts.map((a) => card(project, a, designRel)).join('\n')}</div>
<div class="none" hidden><b>No artifact matches this search</b><div>Clear the search or pick All to see every artifact again.</div><button type="button">Clear filters</button></div>
<script>${SCRIPT}</script>`;
  }

  return page(`${project} · Artifacts · kodi`, top + main);
}

export interface ProjectSummary {
  slug: string;
  root: string;
  artifacts: number;
  /** Link to the project's board: its tickets and its documents. */
  tickets?: boolean;
}

/** The server's home: every project kodi knows, each linking to its gallery. */
export function renderProjects(projects: ProjectSummary[], address: string): string {
  const n = `${projects.length} project${projects.length === 1 ? '' : 's'}`;
  const top = header('kodi', `${n} · registered by kodi artifacts`, address);
  const main = projects.length
    ? `<div class="grid projects">${projects
        .map(
          (p) => `<div class="card project">
<div class="body"><div class="row"><div class="slug mono">${esc(p.slug)}</div></div>
<div class="meta mono">${esc(p.root)}</div>
<div class="links"><a href="${esc(galleryPath(p.slug))}">Artifacts <span>${p.artifacts}</span></a>${p.tickets ? `<a href="${esc(ticketsPath(p.slug))}">Tickets</a><a href="${esc(documentsPath(p.slug))}">Documents</a>` : ''}</div></div></div>`,
        )
        .join('\n')}</div>`
    : `<div class="empty"><div class="icon">${ICON.empty}</div><h2>No projects yet</h2>
<p>Run <span class="mono">kodi artifacts</span> in a project and it shows up here.</p></div>`;
  return page('kodi', top + main);
}

const VIEWER_CSS = `
:root{--bg:#f5f5f4;--dot:#d6d3d1;--bar:#fff;--fg:#18181b;--muted:#6b6b76;--line:#e4e4e7;--primary:#422ad5;--strip:#52525b;
--ok-bg:#dcf5ea;--ok-fg:#006b45;--warn-bg:#fff4d1;--warn-fg:#8a5b00}
@media (prefers-color-scheme: dark){:root{--bg:#141619;--dot:#2c3036;--bar:#191e24;--fg:#ecf9ff;--muted:#9aa7b4;--line:#2e3640;--primary:#605dff;--strip:#c1c7cf;
--ok-bg:rgba(0,211,144,.16);--ok-fg:#00d390;--warn-bg:rgba(252,183,0,.16);--warn-fg:#fcb700}}
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:var(--bg);color:var(--fg);font:13px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.top{position:fixed;top:0;left:0;right:0;z-index:5;display:flex;align-items:center;gap:12px;padding:8px 12px;background:var(--bar);border-bottom:1px solid var(--line);flex-wrap:wrap}
.top a{color:inherit}
.crumbs{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 280px}
.crumbs .back{color:var(--muted);text-decoration:none}
.crumbs .back:hover{color:var(--primary)}
.crumbs h1{margin:0;font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.badge{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;border:1px solid transparent}
.badge.approved{background:var(--ok-bg);color:var(--ok-fg)}
.badge.draft{background:var(--warn-bg);color:var(--warn-fg)}
.badge.unlisted{border-color:var(--line);color:var(--muted)}
.tools{display:flex;align-items:center;gap:4px}
.tools button,.tools a.btn,.tab{height:28px;min-width:28px;padding:0 10px;border-radius:6px;border:1px solid var(--line);background:var(--bar);color:var(--fg);font:inherit;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.tools button:hover,.tools a.btn:hover,.tab:hover{border-color:var(--primary)}
.tools a.btn.primary{background:var(--primary);border-color:var(--primary);color:#fff}
.page-pick{display:inline-flex;align-items:center;gap:6px;color:var(--muted)}
.page-pick[hidden]{display:none}
.page-pick select{height:28px;max-width:220px;padding:0 8px;border-radius:6px;border:1px solid var(--line);background:var(--bar);color:var(--fg);font:inherit;cursor:pointer}
.page-pick select:hover,.page-pick select:focus{border-color:var(--primary);outline:none}
.tab[aria-pressed=true]{background:var(--primary);border-color:var(--primary);color:#fff}
#viewport{position:fixed;inset:45px 0 0 0;overflow:hidden;cursor:default;touch-action:none;
background-image:radial-gradient(var(--dot) 1px,transparent 1px)}
.embed #viewport{inset:0}
#world{position:absolute;top:0;left:0;transform-origin:0 0}
.board{position:absolute;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.12),0 8px 24px rgba(0,0,0,.06)}
.board iframe{display:block;border:0;background:#fff;pointer-events:none}
.strip{position:absolute;left:0;bottom:100%;width:calc(100% / var(--inv,1));transform:scale(var(--inv,1));transform-origin:bottom left;
display:flex;align-items:center;gap:6px;padding:0 0 6px;font-size:12px;color:var(--strip);white-space:nowrap}
.strip-name{overflow:hidden;text-overflow:ellipsis}
.strip-tag{font-size:10px;padding:1px 6px;border-radius:999px;background:var(--primary);color:#fff}
.strip-open{margin-left:auto;border:0;background:none;color:var(--primary);font:inherit;font-size:12px;cursor:pointer;padding:0;opacity:0}
.board:hover .strip-open,.strip-open:focus{opacity:1}
.board.no-tag .strip-tag,.board.no-tag .strip-open{display:none}
.board.no-strip .strip{display:none}
.panning #viewport{cursor:grabbing}
.note-title{position:absolute;width:max-content;font-size:72px;font-weight:700;line-height:1.1;white-space:pre-wrap;color:var(--fg)}
.note-sticky{position:absolute;padding:16px;font-size:16px;line-height:1.45;white-space:pre-wrap;color:#18181b;box-shadow:0 2px 6px rgba(0,0,0,.12);border-radius:2px}
.note-shape{position:absolute;border:2px solid var(--muted);padding:8px;white-space:pre-wrap}
.note-oval{border-radius:50%}
.note-section{border-style:dashed;border-radius:12px}
#focus{position:fixed;inset:0;z-index:10;background:var(--bg);display:flex;flex-direction:column}
#focus[hidden]{display:none}
.focus-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--bar);border-bottom:1px solid var(--line)}
.focus-bar b{flex:1;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#focus-stage{flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden}
#focus-stage iframe{border:0;background:#fff;flex-shrink:0;transform-origin:center;box-shadow:0 8px 32px rgba(0,0,0,.15)}
#focus-stage.fill iframe{width:100%;height:100%;transform:none;box-shadow:none}
.help{color:var(--muted);font-size:12px}
@media (max-width:700px){.help{display:none}}
`;

/** A saved Claude Design canvas, laid out as it was made: artboards, notes and pages. */
export function renderCanvasViewer(opts: {
  canvas: unknown;
  /** The canvas folder's URL, with its trailing slash: artboards load relative to it. */
  base: string;
  project: string;
  artifact: Artifact;
  embed: boolean;
}): string {
  const { canvas, base, project, artifact: a, embed } = opts;
  const title =
    (canvas &&
    typeof canvas === 'object' &&
    typeof (canvas as { title?: unknown }).title === 'string'
      ? (canvas as { title: string }).title
      : '') || a.slug;
  const data = JSON.stringify({ canvas, base, embed }).replace(/</g, '\\u003c');
  const original = a.link
    ? `<a class="btn primary" href="${esc(a.link)}" target="_blank" rel="noopener">Open original</a>`
    : '';
  const chrome = embed
    ? ''
    : `<div class="top">
<div class="crumbs"><a class="back" href="${esc(galleryPath(project))}">← ${esc(project)} · Artifacts</a><span class="help">/</span>
<h1>${esc(title)}</h1><span class="badge ${a.status.toLowerCase()}">${a.status}</span>
<span class="help mono">${esc(a.slug)}/${a.version ? ` · ${esc(a.version)}` : ''}</span></div>
<label class="page-pick" hidden>Page <select id="page-select" aria-label="Page"></select></label>
<div class="tools"><button id="zoom-out" type="button" aria-label="Zoom out">−</button><button id="zoom" type="button" title="100%">100%</button>
<button id="zoom-in" type="button" aria-label="Zoom in">+</button><button id="fit" type="button">Fit</button>${original}</div>
</div>
<div id="focus" hidden><div class="focus-bar"><button id="focus-close" type="button" class="tab">← Canvas</button><b id="focus-name"></b>
<span id="focus-count" class="help"></span><button id="focus-prev" type="button" class="tab" aria-label="Previous artboard">←</button>
<button id="focus-next" type="button" class="tab" aria-label="Next artboard">→</button></div><div id="focus-stage"></div></div>`;
  return page(
    `${title} · ${project} · kodi`,
    `${chrome}<div id="viewport"><div id="world"></div></div>
<script type="application/json" id="kodi-canvas">${data}</script>
<script src="/__kodi/canvas/viewer.js"></script>`,
    VIEWER_CSS,
    embed ? 'embed' : '',
  );
}
