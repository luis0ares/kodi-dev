// @vitest-environment jsdom

// The document sheet: one document whole over 80% of the page, its front matter
// with every ID a link, its body section by section; links replace the document,
// each one an entry of the browser's history, which Back and Forward walk.

import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useArtifactHistory } from '@/app/components/useArtifactHistory';
import type { ArtifactView } from '@/lib/tickets/types';

vi.mock('@/app/actions/board', () => ({
  getDocuments: vi.fn(),
  getBoard: vi.fn(),
  getArtifact: vi.fn(),
}));
import { getArtifact } from '@/app/actions/board';
vi.mock('mermaid', () => ({
  default: { initialize: vi.fn(), render: vi.fn(async () => ({ svg: '<svg></svg>' })) },
}));
import { ArtifactSheet } from '@/app/components/ArtifactSheet';

const getArtifactMock = vi.mocked(getArtifact);

const KNOWN = ['HLD-0001', 'PRD-0001', 'PRD-0002', 'ADR-0001'];

const doc = (id: string, over: Partial<ArtifactView> = {}): ArtifactView => ({
  id,
  kind: id.slice(0, 3).toLowerCase(),
  type: 'feature',
  name: `Name of ${id}`,
  status: 'approved',
  openQuestions: 0,
  frontMatter: [
    { key: 'id', values: [{ text: id }] },
    { key: 'status', values: [{ text: 'approved' }] },
    { key: 'derived_from', values: [{ text: 'HLD-0001', id: 'HLD-0001' }] },
    { key: 'related_adrs', values: [] },
  ],
  sections: [
    {
      heading: '1. Overview',
      blocks: [
        { type: 'text', text: 'It follows **ADR-0001** and `PRD-0009` stays code.' },
        {
          type: 'table',
          header: ['ID', 'Requirement'],
          rows: [['FR-01', 'Builds on PRD-0002#FR-03']],
        },
      ],
    },
  ],
  known: KNOWN,
  ...over,
});

const DOCS: Record<string, ArtifactView> = {
  'HLD-0001': doc('HLD-0001', { kind: 'hld', type: 'module' }),
  'PRD-0001': doc('PRD-0001', {
    frontMatter: [
      { key: 'id', values: [{ text: 'PRD-0001' }] },
      { key: 'derived_from', values: [{ text: 'HLD-0001', id: 'HLD-0001' }] },
      { key: 'related_adrs', values: [{ text: 'ADR-0001', id: 'ADR-0001' }] },
      { key: 'superseded_by', values: [{ text: 'PRD-0002', id: 'PRD-0002' }] },
    ],
    status: 'deprecated',
  }),
  'PRD-0002': doc('PRD-0002'),
  'ADR-0001': doc('ADR-0001', { kind: 'adr', type: 'lightweight' }),
};

/** The sheet with a real history, opened on `first`. */
function Harness({ first }: { first: string | null }) {
  const nav = useArtifactHistory();
  return (
    <>
      <button type="button" onClick={() => first && nav.open(first)}>
        open-from-page
      </button>
      <ArtifactSheet project="shop" nav={nav} version={0} />
    </>
  );
}

async function openSheet(first: string) {
  getArtifactMock.mockImplementation(async (_p, id) =>
    DOCS[id] ? { artifact: DOCS[id] } : { error: `no document "${id}"` },
  );
  render(<Harness first={first} />);
  await act(async () => {
    screen.getByText('open-from-page').click();
  });
  return screen.getByRole('dialog');
}

const title = () => screen.getByRole('heading', { level: 2 }).textContent;
const press = async (name: string) => {
  await act(async () => {
    screen.getByRole('button', { name }).click();
  });
};

/** Wait for the browser to settle on the entry a back or forward moved to. */
const settle = (check: () => void) => waitFor(check);

/** The `?doc=` of the page's URL. */
const docParam = () => new URL(window.location.href).searchParams.get('doc');

beforeEach(() => {
  window.history.replaceState(null, '', '/shop/documents');
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('useArtifactHistory', () => {
  it('records each document in the browser history, with ?doc= in the URL', async () => {
    const { result } = renderHook(() => useArtifactHistory());
    expect(result.current.current).toBeNull();
    const before = window.history.length;
    act(() => result.current.open('HLD-0001'));
    act(() => result.current.go('PRD-0001'));
    act(() => result.current.go('ADR-0001'));
    expect(window.history.length).toBe(before + 3);
    expect(docParam()).toBe('ADR-0001');
    expect(window.location.pathname).toBe('/shop/documents');
    expect(result.current.history).toEqual(['HLD-0001', 'PRD-0001', 'ADR-0001']);
    act(() => result.current.go('ADR-0001'));
    expect(window.history.length).toBe(before + 3);
  });

  it('follows the browser back and forward, and a new link drops what was ahead', async () => {
    const { result } = renderHook(() => useArtifactHistory());
    act(() => result.current.open('HLD-0001'));
    act(() => result.current.go('PRD-0001'));
    act(() => result.current.go('ADR-0001'));

    window.history.back();
    await settle(() => expect(result.current.current).toBe('PRD-0001'));
    expect(docParam()).toBe('PRD-0001');
    act(() => result.current.back());
    await settle(() => expect(result.current.current).toBe('HLD-0001'));
    expect(result.current.canBack).toBe(false);
    act(() => result.current.back());
    expect(result.current.current).toBe('HLD-0001');

    window.history.forward();
    await settle(() => expect(result.current.current).toBe('PRD-0001'));
    act(() => result.current.go('PRD-0002'));
    expect(result.current.history).toEqual(['HLD-0001', 'PRD-0001', 'PRD-0002']);
    expect(result.current.canForward).toBe(false);

    act(() => result.current.jump(0));
    await settle(() => expect(result.current.current).toBe('HLD-0001'));
    act(() => result.current.forward());
    await settle(() => expect(result.current.current).toBe('PRD-0001'));
  });

  it('closes as an entry of its own, which Back reopens', async () => {
    const { result } = renderHook(() => useArtifactHistory());
    act(() => result.current.open('HLD-0001'));
    act(() => result.current.go('PRD-0001'));
    act(() => result.current.close());
    expect(result.current.current).toBeNull();
    expect(docParam()).toBeNull();
    window.history.back();
    await settle(() => expect(result.current.current).toBe('PRD-0001'));
    expect(result.current.history).toEqual(['HLD-0001', 'PRD-0001']);
    act(() => result.current.open('ADR-0001'));
    expect(result.current.history).toEqual(['ADR-0001']);
  });

  it('opens the document the page was loaded on, and ignores one that is not an ID', async () => {
    window.history.replaceState(null, '', '/shop/documents?doc=PRD-0002&x=1');
    const { result, unmount } = renderHook(() => useArtifactHistory('PRD-0002'));
    expect(result.current.current).toBe('PRD-0002');
    expect(result.current.history).toEqual(['PRD-0002']);
    // Following a link and coming back reopens the document the page loaded on.
    act(() => result.current.go('HLD-0001'));
    window.history.back();
    await settle(() => expect(result.current.current).toBe('PRD-0002'));
    unmount();
    expect(renderHook(() => useArtifactHistory('../etc')).result.current.current).toBeNull();
  });

  it('keeps the other query parameters and what else the history entry holds', () => {
    window.history.replaceState({ __NA: true }, '', '/shop/documents?x=1');
    const { result } = renderHook(() => useArtifactHistory());
    act(() => result.current.open('HLD-0001'));
    expect(window.location.search).toBe('?x=1&doc=HLD-0001');
    expect(window.history.state).toMatchObject({ __NA: true });
  });
});

describe('ArtifactSheet', () => {
  it('is closed until a document is opened, then covers 80% of the page', async () => {
    render(<Harness first={null} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    const sheet = await openSheet('HLD-0001');
    expect(sheet.className).toContain('w-[80%]');
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    expect(title()).toBe('Name of HLD-0001');
    expect(getArtifactMock).toHaveBeenCalledWith('shop', 'HLD-0001');
  });

  it('draws the front matter, with every ID a link, and the body by section', async () => {
    const sheet = await openSheet('PRD-0001');
    const fm = within(sheet).getByRole('region', { name: 'Front matter' });
    expect(within(fm).getByText('related_adrs')).toBeInTheDocument();
    expect(within(fm).getByRole('button', { name: 'ADR-0001' })).toBeInTheDocument();
    expect(within(fm).getByRole('button', { name: 'HLD-0001' })).toBeInTheDocument();
    expect(within(fm).getByText('PRD-0001')).not.toHaveRole('button');

    expect(within(sheet).getByRole('heading', { name: '1. Overview' })).toBeInTheDocument();
    expect(within(sheet).getByRole('table')).toBeInTheDocument();
    // An ID of the project in the body is a link, qualified or not; one that is not
    // in the project, or sits in inline code, stays text.
    expect(within(sheet).getByRole('button', { name: 'PRD-0002#FR-03' })).toBeInTheDocument();
    expect(within(sheet).getByText('PRD-0009').tagName).toBe('CODE');
    expect(within(sheet).getByText('ADR-0001', { selector: 'strong' })).toBeInTheDocument();
  });

  it('says a deprecated document was replaced, with a link to the replacement', async () => {
    const sheet = await openSheet('PRD-0001');
    const note = within(sheet).getByRole('note');
    expect(note).toHaveTextContent('Deprecated: replaced by');
    await act(async () => {
      within(note).getByRole('button', { name: 'PRD-0002' }).click();
    });
    expect(title()).toBe('Name of PRD-0002');
  });

  /** Opens `PRD-0001` with this status and these front matter lines. */
  async function openWith(status: string, lines: ArtifactView['frontMatter']) {
    getArtifactMock.mockImplementation(async (_p, id) => ({
      artifact:
        id === 'PRD-0001'
          ? doc(id, {
              status,
              frontMatter: [{ key: 'id', values: [{ text: id }] }, ...lines],
              known: [...KNOWN, 'PRD-0003'],
            })
          : doc(id),
    }));
    render(<Harness first="PRD-0001" />);
    await act(async () => {
      screen.getByText('open-from-page').click();
    });
    return screen.getByRole('dialog');
  }
  const link = (id: string, status?: string) => ({ text: id, id, ...(status ? { status } : {}) });
  const notices = () => screen.queryAllByRole('note').map((n) => n.textContent);

  it.each(['draft', 'review', 'approved', 'amended', 'superseded', 'deprecated'])(
    'writes the status %s beside the title, on its dot',
    async (status) => {
      const sheet = await openWith(status, []);
      expect(within(sheet).getByText(status)).toHaveAttribute('data-status', status);
    },
  );

  it('draws every link of the front matter as a link, and the reason as text', async () => {
    const sheet = await openWith('approved', [
      { key: 'superseded_by', values: [] },
      { key: 'supersedes', values: [link('PRD-0002'), link('PRD-0003')] },
      { key: 'amended_by', values: [link('PRD-0003', 'draft')] },
      { key: 'amends', values: [link('PRD-0002')] },
      { key: 'deprecated_reason', values: [{ text: 'The channel was closed' }] },
    ]);
    const fm = within(sheet).getByRole('region', { name: 'Front matter' });
    const value = (key: string) => within(fm).getByText(key).nextElementSibling as HTMLElement;
    const ids = (key: string) =>
      within(value(key))
        .queryAllByRole('button')
        .map((b) => b.textContent);
    expect(value('superseded_by')).toHaveTextContent('—');
    expect(ids('supersedes')).toEqual(['PRD-0002', 'PRD-0003']);
    expect(ids('amended_by')).toEqual(['PRD-0003']);
    expect(ids('amends')).toEqual(['PRD-0002']);
    expect(value('deprecated_reason')).toHaveTextContent('The channel was closed');
    await act(async () => {
      within(value('supersedes')).getByRole('button', { name: 'PRD-0002' }).click();
    });
    expect(title()).toBe('Name of PRD-0002');
  });

  it('says what replaced a superseded document, with a link that opens it', async () => {
    await openWith('superseded', [
      { key: 'superseded_by', values: [link('PRD-0002')] },
      { key: 'amended_by', values: [link('PRD-0003', 'superseded')] },
    ]);
    expect(notices()).toEqual(['Replaced byPRD-0002']);
    const note = screen.getByRole('note');
    expect(note).toHaveClass('alert-error');
    await act(async () => {
      within(note).getByRole('button', { name: 'PRD-0002' }).click();
    });
    expect(title()).toBe('Name of PRD-0002');
  });

  it.each(['approved', 'amended'])(
    'says an %s document will be replaced once its replacement is approved',
    async (status) => {
      await openWith(status, [{ key: 'superseded_by', values: [link('PRD-0002')] }]);
      expect(notices()).toEqual(['Will be replaced, once it is approved, byPRD-0002']);
      expect(screen.getByRole('note')).toHaveClass('alert-warning');
    },
  );

  it('names each correction of an amended document, those in force apart from those waiting', async () => {
    await openWith('amended', [
      {
        key: 'amended_by',
        values: [link('PRD-0002', 'approved'), link('ADR-0001', 'amended'), link('PRD-0003', 'review')],
      },
    ]);
    expect(notices()).toEqual([
      'Corrected byPRD-0002ADR-0001',
      'Will be corrected, once it is approved, byPRD-0003',
    ]);
    await act(async () => {
      within(screen.getAllByRole('note')[0]).getByRole('button', { name: 'PRD-0002' }).click();
    });
    expect(title()).toBe('Name of PRD-0002');
  });

  it('says an approved document with only a waiting correction will be corrected', async () => {
    await openWith('approved', [{ key: 'amended_by', values: [link('PRD-0003', 'draft')] }]);
    expect(notices()).toEqual(['Will be corrected, once it is approved, byPRD-0003']);
  });

  it('follows the status of the document when the one of its correction is not known', async () => {
    await openWith('amended', [{ key: 'amended_by', values: [link('PRD-0003')] }]);
    expect(notices()).toEqual(['Corrected byPRD-0003']);
    cleanup();
    await openWith('approved', [{ key: 'amended_by', values: [link('PRD-0003')] }]);
    expect(notices()).toEqual(['Will be corrected, once it is approved, byPRD-0003']);
  });

  it('says what a correction corrects, and links back to it', async () => {
    await openWith('approved', [{ key: 'amends', values: [link('PRD-0002')] }]);
    expect(notices()).toEqual(['CorrectsPRD-0002']);
    await act(async () => {
      within(screen.getByRole('note')).getByRole('button', { name: 'PRD-0002' }).click();
    });
    expect(title()).toBe('Name of PRD-0002');
  });

  it('says a deprecated document is no longer true, and why, an ID in the reason a link', async () => {
    await openWith('deprecated', [
      { key: 'superseded_by', values: [] },
      { key: 'deprecated_reason', values: [{ text: 'The channel of PRD-0002 was closed' }] },
    ]);
    expect(notices()).toEqual(['No longer trueThe channel of PRD-0002 was closed']);
    const note = screen.getByRole('note');
    expect(note).toHaveClass('alert-error');
    expect(within(note).getByRole('button', { name: 'PRD-0002' })).toBeInTheDocument();
  });

  it('says so when a deprecated document has no reason', async () => {
    await openWith('deprecated', [{ key: 'superseded_by', values: [] }]);
    expect(notices()).toEqual(['No longer trueNo reason recorded']);
  });

  it('says nothing under the title of a document with no link and no reason', async () => {
    await openWith('approved', [{ key: 'superseded_by', values: [] }]);
    expect(notices()).toEqual([]);
  });

  it('replaces the document on a link, and walks the history with Back and Forward', async () => {
    const sheet = await openSheet('PRD-0001');
    const back = () => screen.getByRole('button', { name: 'Back' });
    const forward = () => screen.getByRole('button', { name: 'Forward' });
    expect(back()).toBeDisabled();
    expect(forward()).toBeDisabled();

    await act(async () => {
      within(within(sheet).getByRole('region', { name: 'Front matter' }))
        .getByRole('button', { name: 'ADR-0001' })
        .click();
    });
    expect(title()).toBe('Name of ADR-0001');
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    await press('Back');
    await settle(() => expect(title()).toBe('Name of PRD-0001'));
    expect(forward()).toBeEnabled();
    await press('Forward');
    await settle(() => expect(title()).toBe('Name of ADR-0001'));

    const trail = screen.getByRole('navigation', { name: 'History' });
    expect(
      within(trail)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['PRD-0001', 'ADR-0001']);
    expect(within(trail).getByRole('button', { name: 'ADR-0001' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await act(async () => {
      within(trail).getByRole('button', { name: 'PRD-0001' }).click();
    });
    await settle(() => expect(title()).toBe('Name of PRD-0001'));
  });

  it('follows the browser Back and Forward, leaves Alt+arrows to it, and closes with Esc', async () => {
    await openSheet('PRD-0001');
    await act(async () => {
      screen.getByRole('button', { name: 'HLD-0001' }).click();
    });
    window.history.back();
    await settle(() => expect(title()).toBe('Name of PRD-0001'));
    window.history.forward();
    await settle(() => expect(title()).toBe('Name of HLD-0001'));
    // The browser goes back on Alt+← by itself; the sheet adds no second step.
    await act(async () => {
      fireEvent.keyDown(document, { key: 'ArrowLeft', altKey: true });
    });
    expect(title()).toBe('Name of HLD-0001');
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the page under it from scrolling while it is open', async () => {
    document.documentElement.style.overflow = 'auto';
    await openSheet('HLD-0001');
    expect(document.documentElement.style.overflow).toBe('hidden');
    await press('Close');
    expect(document.documentElement.style.overflow).toBe('auto');
    document.documentElement.style.overflow = '';
  });

  it('closes on the close button and on the backdrop', async () => {
    await openSheet('HLD-0001');
    await press('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => {
      screen.getByText('open-from-page').click();
    });
    const backdrop = document.querySelector('[aria-hidden="true"].fixed') as HTMLElement;
    await act(async () => {
      backdrop.click();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('draws a mermaid block as a diagram, and any other code as code', async () => {
    getArtifactMock.mockResolvedValue({
      artifact: doc('HLD-0001', {
        sections: [
          {
            heading: '9. Diagrams',
            blocks: [
              { type: 'code', lang: 'mermaid', code: 'flowchart LR\n  A --> B' },
              { type: 'code', lang: 'sql', code: 'select 1' },
            ],
          },
        ],
      }),
    });
    render(<Harness first="HLD-0001" />);
    await act(async () => {
      screen.getByText('open-from-page').click();
    });
    expect(await screen.findByRole('figure', { name: 'Diagram' })).toBeInTheDocument();
    expect(screen.getByText('select 1').tagName).toBe('CODE');
  });

  it('says why a document could not be read', async () => {
    getArtifactMock.mockResolvedValue({ error: 'no document "HLD-0009" in this project' });
    render(<Harness first="HLD-0009" />);
    await act(async () => {
      screen.getByText('open-from-page').click();
    });
    expect(screen.getByRole('alert')).toHaveTextContent('no document "HLD-0009" in this project');
  });

  it('renders every string as text, never as markup', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    getArtifactMock.mockResolvedValue({
      artifact: doc('HLD-0001', {
        name: hostile,
        sections: [{ heading: hostile, blocks: [{ type: 'text', text: hostile }] }],
      }),
    });
    render(<Harness first="HLD-0001" />);
    await act(async () => {
      screen.getByText('open-from-page').click();
    });
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getAllByText(hostile).length).toBeGreaterThan(1);
  });
});
