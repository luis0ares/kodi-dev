// @vitest-environment jsdom

// The documents page: each planning as a tree that follows `derived_from`, every
// document with its type, status and open questions; the shell both pages share; and
// the live refetch on a change tick.

import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { Documents } from '@/app/components/Documents';
import { LoadError } from '@/app/components/Nav';
import { Shell } from '@/app/components/Shell';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DOCUMENT_STATUSES, type DocumentNode, type DocumentsModel } from '@/lib/tickets/types';

vi.mock('@/app/actions/board', () => ({
  getDocuments: vi.fn(),
  getBoard: vi.fn(),
  getArtifact: vi.fn(),
}));
import { getDocuments } from '@/app/actions/board';
import { LiveDocuments } from '@/app/components/LiveDocuments';

const getDocumentsMock = vi.mocked(getDocuments);

const node = (over: Partial<DocumentNode> & { id: string }): DocumentNode => ({
  kind: over.id.slice(0, 3).toLowerCase(),
  type: 'feature',
  name: `Name of ${over.id}`,
  status: 'approved',
  openQuestions: 0,
  alsoFrom: [],
  children: [],
  ...over,
});

const MODEL: DocumentsModel = {
  hlds: [
    {
      ...node({
        id: 'HLD-0001',
        name: 'Notifications',
        children: [
          node({
            id: 'PRD-0001',
            name: 'Opt-in',
            children: [
              node({
                id: 'FDD-0001',
                name: 'Flow',
                status: 'review',
                children: [
                  node({
                    id: 'ADR-0001',
                    name: 'Queue',
                    type: 'lightweight',
                    status: 'draft',
                    openQuestions: 2,
                    alsoFrom: ['HLD-0001'],
                  }),
                ],
              }),
            ],
          }),
          node({ id: 'ADR-0002', name: 'Broker', type: 'full' }),
        ],
      }),
      tickets: 3,
    },
    {
      ...node({
        id: 'HLD-0002',
        name: 'Billing',
        type: 'module',
        status: 'draft',
        openQuestions: 3,
      }),
      tickets: 0,
    },
  ],
};

class FakeEventSource {
  static last: FakeEventSource;
  closed = false;
  private readonly listeners = new Set<() => void>();
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(_type: string, cb: () => void): void {
    this.listeners.add(cb);
  }
  close(): void {
    this.closed = true;
  }
  emit(): void {
    for (const cb of this.listeners) cb();
  }
}

beforeEach(() => {
  getDocumentsMock.mockReset();
  vi.stubGlobal('EventSource', FakeEventSource);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Documents', () => {
  it('draws one section per HLD, with what derives from it nested by derivation', () => {
    render(<Documents model={MODEL} onOpen={() => {}} />);
    const first = screen.getByRole('region', { name: /HLD-0001/ });
    const second = screen.getByRole('region', { name: /HLD-0002/ });

    // HLD → PRD → FDD → ADR, and a second ADR straight under the HLD
    const top = within(first).getAllByRole('list')[0];
    const topItems = Array.from(top.children) as HTMLElement[];
    expect(
      topItems.map((li) => within(li).getAllByText(/^[A-Z]{3}-\d{4}$/)[0].textContent),
    ).toEqual(['PRD-0001', 'ADR-0002']);
    const fdd = within(topItems[0]).getByText('FDD-0001').closest('li') as HTMLElement;
    expect(within(fdd).getByText('ADR-0001')).toBeInTheDocument();
    expect(within(topItems[1]).queryByText('ADR-0001')).toBeNull();

    expect(within(second).getByText('Nothing derives from it yet')).toBeInTheDocument();
  });

  it('shows the type, the status and the open questions of every document', () => {
    render(<Documents model={MODEL} onOpen={() => {}} />);
    const adr = screen.getByText('ADR-0001').closest('button') as HTMLElement;
    expect(within(adr).getByText('Queue')).toBeInTheDocument();
    expect(within(adr).getByText('lightweight')).toBeInTheDocument();
    expect(within(adr).getByText('draft').closest('.kd-status')).toHaveAttribute('data-status', 'draft');
    expect(within(adr).getByText('2 open')).toHaveAttribute('title', 'Open questions');
    expect(within(adr).getByText('also from HLD-0001')).toBeInTheDocument();

    const hld = screen.getByText('HLD-0001').closest('button') as HTMLElement;
    expect(within(hld).getByText('approved').closest('.kd-status')).toHaveAttribute(
      'data-status',
      'approved',
    );
    // No open question, nothing said about them.
    expect(within(hld).queryByText(/open$/)).toBeNull();
    expect(screen.getByText('3 tickets')).toBeInTheDocument();
    expect(screen.getByText('0 tickets')).toBeInTheDocument();
  });

  it('names the six statuses in the legend and on each dot', () => {
    const children = DOCUMENT_STATUSES.map((status, i) =>
      node({ id: `PRD-000${i + 1}`, status }),
    );
    const { container } = render(
      <Documents
        model={{ hlds: [{ ...node({ id: 'HLD-0001', children }), tickets: 0 }] }}
        onOpen={() => {}}
      />,
    );
    const legend = Array.from(container.querySelectorAll('.kd-status:not(.kd-dot-only)'));
    const names = ['draft', 'review', 'approved', 'amended', 'superseded', 'deprecated'];
    expect(legend.map((s) => s.textContent)).toEqual(names);
    expect(legend.map((s) => s.getAttribute('data-status'))).toEqual(names);
    names.forEach((status, i) => {
      const line = screen.getByRole('button', { name: new RegExp(`^Open PRD-000${i + 1}`) });
      const dot = line.querySelector('.kd-status')!;
      expect(dot).toHaveAttribute('data-status', status);
      expect(dot).toHaveAttribute('title', status);
      expect(dot).toHaveTextContent(status);
    });
  });

  it('gives each of the six statuses a color of its own', () => {
    const css = readFileSync(resolve(process.cwd(), '../assets/shell/shell.css'), 'utf-8');
    const colorOf = (status: string) => {
      const rule = css
        .split('}')
        .find((r) => r.includes(`.kd-status[data-status='${status}']`) && r.includes('--kd-dot-color:'));
      const name = /--kd-dot-color: var\((--[a-z-]+)\)/.exec(rule ?? '')?.[1] ?? '--kd-draft';
      return new RegExp(`${name}: (#[0-9a-f]{6});`).exec(css)?.[1];
    };
    const colors = DOCUMENT_STATUSES.map(colorOf);
    expect(colors).not.toContain(undefined);
    expect(new Set(colors).size).toBe(DOCUMENT_STATUSES.length);
  });

  it('keeps the ticket and document counts on the line of its HLD', () => {
    render(<Documents model={MODEL} onOpen={() => {}} />);
    const header = screen.getByRole('button', { name: /^Open HLD-0001/ }).parentElement!;
    expect(header.className).not.toContain('flex-wrap');
    expect(screen.getByRole('button', { name: /^Open HLD-0001/ }).className).toContain('flex-1');
    expect(within(header).getByText('3 tickets').className).toContain('shrink-0');
    expect(within(header).getByText('4 documents')).toBeInTheDocument();
    expect(screen.getByText('2 HLDs · 6 documents')).toBeInTheDocument();
  });

  it('folds an HLD away, and an HLD with nothing under it has nothing to fold', async () => {
    render(<Documents model={MODEL} onOpen={() => {}} />);
    const fold = screen.getByRole('button', { name: 'Fold HLD-0001' });
    expect(fold).toHaveAttribute('aria-expanded', 'true');
    await act(async () => fold.click());
    expect(screen.queryByText('PRD-0001')).toBeNull();
    expect(screen.getByRole('button', { name: 'Unfold HLD-0001' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('button', { name: /Fold HLD-0002/ })).toBeDisabled();
  });

  it('opens a document when its line is clicked', () => {
    const onOpen = vi.fn();
    render(<Documents model={MODEL} onOpen={onOpen} />);
    screen.getByRole('button', { name: /^Open FDD-0001/ }).click();
    screen.getByRole('button', { name: /^Open HLD-0001/ }).click();
    expect(onOpen.mock.calls).toEqual([['FDD-0001'], ['HLD-0001']]);
  });

  it('says so when the project has no HLD yet', () => {
    render(<Documents model={{ hlds: [] }} onOpen={() => {}} />);
    expect(screen.getByText('No HLD yet')).toBeInTheDocument();
  });

  it('renders names as text, never as markup', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { container } = render(
      <Documents
        model={{ hlds: [{ ...node({ id: 'HLD-0001', name: hostile }), tickets: 0 }] }}
        onOpen={() => {}}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText(hostile)).toBeInTheDocument();
  });
});

describe('Shell', () => {
  const SHELL = {
    projects: [
      { slug: 'shop', artifacts: 4, tickets: 3, documents: 9 },
      { slug: 'blog', artifacts: 0, tickets: 0, documents: 1 },
    ],
    address: '127.0.0.1:41000',
  };

  it('links the three pages of a project, with their counts, and marks the current one', () => {
    render(
      <Shell shell={SHELL} project="shop" page="documents" label="Documents">
        <p>page</p>
      </Shell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Project pages' });
    const link = (name: RegExp) => within(nav).getByRole('link', { name });
    expect(link(/Artifacts/)).toHaveAttribute('href', '/shop/artifacts');
    expect(link(/Tickets/)).toHaveAttribute('href', '/shop/tickets');
    expect(link(/Documents/)).toHaveAttribute('href', '/shop/documents');
    expect(link(/Documents/)).toHaveAttribute('aria-current', 'page');
    expect(link(/Tickets/)).not.toHaveAttribute('aria-current');
    expect(link(/Artifacts/)).toHaveTextContent('Artifacts4');
    expect(screen.getByText('page')).toBeInTheDocument();
    expect(screen.getByRole('banner')).toHaveTextContent('shop/Documents');
  });

  it('switches project, and carries the theme and collapse buttons shell.js runs', () => {
    render(
      <Shell shell={SHELL} project="shop" page="tickets" label="Tickets">
        <p>page</p>
      </Shell>,
    );
    const menu = screen.getByText('Projects').parentElement!;
    expect(within(menu).getByRole('link', { name: 'blog' })).toHaveAttribute('href', '/blog/documents');
    expect(within(menu).getByRole('link', { name: 'shop' })).toHaveAttribute('aria-current', 'true');
    expect(within(menu).getByRole('link', { name: 'All projects' })).toHaveAttribute('href', '/');
    expect(screen.getByTitle('Switch theme')).toHaveAttribute('data-kd-theme');
    expect(screen.getByTitle('Collapse the sidebar')).toHaveAttribute('data-kd-collapse');
    expect(screen.getByText('127.0.0.1:41000')).toBeInTheDocument();
  });

  it('says what could not be read, and nothing when all was', () => {
    const { rerender } = render(<LoadError error="az: not logged in" />);
    expect(screen.getByRole('alert')).toHaveTextContent('az: not logged in');
    rerender(<LoadError />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('LiveDocuments', () => {
  it('renders the model it was given, then refetches on a change tick', async () => {
    getDocumentsMock.mockResolvedValue({
      hlds: [{ ...node({ id: 'HLD-0003', name: 'Search' }), tickets: 0 }],
    });
    render(<LiveDocuments initialModel={MODEL} project="shop" />);
    expect(screen.getByText('Notifications')).toBeInTheDocument();
    expect(getDocumentsMock).not.toHaveBeenCalled();
    expect(FakeEventSource.last.url).toBe('/shop/tickets/events');

    act(() => FakeEventSource.last.emit());
    await waitFor(() => expect(screen.getByText('Search')).toBeInTheDocument());
    expect(getDocumentsMock).toHaveBeenCalledWith('shop');
    expect(screen.queryByText('Notifications')).toBeNull();
  });

  it('closes the stream when it leaves the page', () => {
    const { unmount } = render(<LiveDocuments initialModel={MODEL} project="shop" />);
    unmount();
    expect(FakeEventSource.last.closed).toBe(true);
  });
});
