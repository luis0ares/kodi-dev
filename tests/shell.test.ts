import { rmSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalTicketProvider } from '../src/providers/local.js';
import { projectSummary, projectsSummary, renderSidebar, renderTop } from '../src/shell.js';
import { AUTHOR, specProject } from './helpers/spec-project.js';
import { ticketDraft } from './helpers/ticket-draft.js';

let p: ReturnType<typeof specProject>;
beforeEach(() => {
  p = specProject();
});
afterEach(() => rmSync(p.dir, { recursive: true, force: true }));

describe('what a project holds', () => {
  it('counts its tickets apart from its documents', async () => {
    const hld = p.approvedHld();
    p.approve(p.create({ kind: 'prd', type: 'feature', name: 'Opt-in', from: [hld] }));
    await new LocalTicketProvider(p.dir).create(ticketDraft(), { hld, author: AUTHOR });
    expect(projectSummary('shop', p.dir, () => '/no/design/folder')).toEqual({
      slug: 'shop',
      root: p.dir,
      artifacts: 0,
      tickets: 1,
      documents: 2,
    });
  });

  it('lists only the projects whose folder exists, by name', () => {
    const list = projectsSummary({ zeta: p.dir, gone: '/no/such/dir', alpha: p.dir }, () => '/x');
    expect(list.map((x) => x.slug)).toEqual(['alpha', 'zeta']);
  });
});

describe('the sidebar', () => {
  const projects = [
    { slug: 'shop', root: '/r', artifacts: 4, tickets: 3, documents: 9 },
    { slug: '<b>', root: '/b', artifacts: 0, tickets: 0, documents: 0 },
  ];

  it('links the pages of the project shown, with their counts, the current one marked', () => {
    const html = renderSidebar({
      projects,
      current: 'shop',
      page: 'tickets',
      address: '127.0.0.1:1',
    });
    expect(html).toContain('<a href="/shop/tickets" title="Tickets" aria-current="page">');
    expect(html).toContain(
      '<span class="kd-label">Documents</span><span class="kd-count">9</span>',
    );
    expect(html).toContain('<a href="/shop/documents" aria-current="true">shop</a>');
    expect(html).toContain('<a class="kd-all" href="/">All projects</a>');
    expect(html).toContain('127.0.0.1:1');
  });

  it('has no project pages on the list of projects, and escapes every name', () => {
    const html = renderSidebar({ projects, address: 'a' });
    expect(html).not.toContain('kd-nav');
    expect(html).toContain('Choose a project');
    expect(html).toContain('&lt;b&gt;');
    expect(html).not.toContain('<b>');
  });

  it('draws the crumbs, the last one not a link', () => {
    expect(
      renderTop([
        { label: 'shop', href: '/shop/documents' },
        { label: 'a<b>', mono: true },
      ]),
    ).toBe(
      '<header class="kd-top"><a class="kd-crumb" href="/shop/documents">shop</a><span class="kd-sep">/</span><span class="kd-here kd-mono">a&lt;b&gt;</span></header>',
    );
  });
});
