// @vitest-environment jsdom

// The ticket sheet: a ticket whole in a side sheet, its main column and side panel in
// a fixed order, nothing drawn for what it lacks, every cited document a pill and every
// ticket on the board a chip, the blocked banner, Needed by and Depends on, Copy link,
// focus and Escape on the top sheet, the URL it is kept in, and the live states.

import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@/app/actions/board', () => ({ getArtifact: vi.fn() }));
vi.mock('mermaid', () => ({ default: { initialize: vi.fn(), render: vi.fn() } }));
import { getArtifact } from '@/app/actions/board';
import { Inline } from '@/app/components/ArtifactSheet';
import { Board } from '@/app/components/Board';
import { TicketSheet, subTaskRowKey } from '@/app/components/TicketSheet';
import type { SheetHistory } from '@/app/components/useArtifactHistory';
import type { ArtifactView, BoardTicket } from '@/lib/tickets/types';
import { boardWith, makeTicket } from './fixtures';

const getArtifactMock = vi.mocked(getArtifact);

const CITED = [
  { id: 'HLD-0001', name: 'The planning', status: 'approved' },
  { id: 'PRD-0001', name: 'The product', status: 'review' },
  { id: 'ADR-0001', name: 'The decision', status: 'draft' },
];

const RICH = makeTicket({
  key: 'TASK-0010',
  name: 'Rich ticket',
  status: 'In progress',
  hld: 'HLD-0001',
  dependsOn: ['TASK-0002', 'TASK-0999'],
  derivedFrom: ['PRD-0001', 'FDD-0009'],
  relatedAdrs: ['ADR-0001'],
  what: 'Per-channel opt-in, per PRD-0001 and TASK-0002.',
  why: 'Users want fewer notifications.',
  inScope: ['Opt-in per channel'],
  outOfScope: ['Quiet hours'],
  acceptanceCriteria: ['PRD-0001#FR-01: The opt-in is saved.', 'Criterion B'],
  subTasks: [{ id: 'ST-01', subTask: 'Add the table', dependsOn: [], status: 'done', notes: 'see ADR-0001' }],
  technicalNotes: ['Pattern: preferences module'],
  pr: 'https://example.com/pr/9',
  workItem: 1196,
  iteration: 'Sprint 12',
  approvedBy: 'Ada Lovelace <ada@example.com>',
  approvedAt: '2026-12-30 10:00 (UTC+00:00)',
  cited: CITED,
  slug: 'rich-ticket',
  author: 'Ada Lovelace <ada@example.com>',
  created: '2026-12-29 09:00 (UTC+00:00)',
});
const DEP = makeTicket({ key: 'TASK-0002', name: 'The dependency', status: 'To review' });
const WAITER = makeTicket({
  key: 'TASK-0020',
  name: 'Waits on rich',
  status: 'Pending',
  dependsOn: ['TASK-0010'],
});

function fakeNav(key: string): SheetHistory {
  return {
    current: key,
    history: [key],
    at: 0,
    canBack: false,
    canForward: false,
    open: vi.fn(),
    go: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    jump: vi.fn(),
    close: vi.fn(),
  };
}

function renderSheet(
  ticket: BoardTicket = RICH,
  {
    tickets = [ticket, DEP, WAITER],
    covered = false,
    gone = false,
    openRows = new Set<string>(),
  }: {
    tickets?: BoardTicket[];
    covered?: boolean;
    gone?: boolean;
    openRows?: ReadonlySet<string>;
  } = {},
) {
  const nav = fakeNav(ticket.key);
  const onOpenDocument = vi.fn();
  const onToggleRow = vi.fn();
  const view = render(
    <TicketSheet
      ticket={ticket}
      tickets={tickets}
      nav={nav}
      onOpenDocument={onOpenDocument}
      covered={covered}
      gone={gone}
      openRows={openRows}
      onToggleRow={onToggleRow}
    />,
  );
  return { ...view, nav, onOpenDocument, onToggleRow, dialog: screen.getByRole('dialog') };
}

const panel = () => screen.getByRole('complementary', { name: 'Ticket details' });
const group = (label: string) => within(panel()).getByRole('group', { name: label });
/** The numbered list of acceptance criteria in a sheet. */
const criteriaList = (root: HTMLElement) =>
  root.querySelector<HTMLElement>('[aria-labelledby="ticket-sheet-criteria"] ol')!;
/** The part of a ticket sheet that scrolls. */
const scrollArea = (sheet: HTMLElement) => sheet.querySelector<HTMLElement>('.overflow-y-auto')!;
const param = (name: string) => new URL(window.location.href).searchParams.get(name);

beforeEach(() => {
  window.history.replaceState(null, '', '/shop/tickets');
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TicketSheet — layout and order', () => {
  it('is a modal dialog over 80% of the page, labelled by the ticket name', () => {
    const { dialog } = renderSheet();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.className).toContain('w-[80%]');
    expect(dialog.className).toContain('min-w-80');
    expect(dialog).toHaveAccessibleName('Rich ticket');
  });

  it('draws the main column in order: what / why, sub tasks, criteria, scope, notes', () => {
    const { dialog } = renderSheet();
    const order = [
      within(dialog).getByText('What'),
      within(dialog).getByRole('heading', { name: 'Sub tasks' }),
      within(dialog).getByRole('heading', { name: /^Acceptance criteria/ }),
      within(dialog).getByRole('heading', { name: 'In scope' }),
      within(dialog).getByRole('heading', { name: 'Out of scope' }),
      within(dialog).getByRole('heading', { name: 'Technical notes' }),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1].compareDocumentPosition(order[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
    expect(within(dialog).getByText('Users want fewer notifications.')).toBeInTheDocument();
  });

  it('draws the side panel groups in order', () => {
    renderSheet();
    const labels = within(panel())
      .getAllByRole('group')
      .map((g) => g.getAttribute('aria-label'));
    expect(labels).toEqual([
      'Approver',
      'Planning',
      'Depends on',
      'Needed by',
      'Derived from',
      'Related ADRs',
      'Pull request',
      'Work item',
      'Iteration',
    ]);
    expect(within(group('Work item')).getByText('1196')).toBeInTheDocument();
    expect(within(group('Iteration')).getByText('Sprint 12')).toBeInTheDocument();
  });

  it('keeps the side panel sticky on wide screens and above the content on a phone', () => {
    renderSheet();
    const cls = panel().className;
    expect(cls).toContain('sm:sticky');
    expect(cls).toContain('overflow-y-auto');
    expect(cls).toContain('max-sm:order-first');
    expect(screen.getByRole('dialog').className).toContain('max-sm:w-full');
  });

  it('draws nothing for what a sparse ticket lacks: no heading, no panel, no table', () => {
    const sparse = makeTicket({
      key: 'TASK-0007',
      what: 'The hint reads as an error.',
      why: '  ',
      derivedFrom: [],
      inScope: [],
      acceptanceCriteria: [],
    });
    const { dialog } = renderSheet(sparse, { tickets: [sparse] });
    expect(within(dialog).queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(within(dialog).queryByText('Why')).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Ticket details' })).toBeNull();
    expect(within(dialog).queryByRole('region', { name: 'Front matter' })).toBeNull();
    expect(within(dialog).queryByText(/None/)).toBeNull();
    expect(within(dialog).queryByText(/Diagrams|Open questions/)).toBeNull();
    expect(within(dialog).queryByRole('note')).toBeNull();
  });

  it('orders the sub tasks by what they wait for, names it and marks the parallel ones', () => {
    const { dialog } = renderSheet(
      makeTicket({
        ...RICH,
        subTasks: [
          { id: 'ST-01', subTask: 'Ship it', dependsOn: ['ST-02', 'ST-03'], status: 'todo' },
          { id: 'ST-02', subTask: 'Add the table', dependsOn: [], status: 'done' },
          { id: 'ST-03', subTask: 'Draw the screen', dependsOn: [], status: 'in progress' },
        ],
      }),
    );
    const section = within(dialog).getByRole('region', { name: 'Sub tasks' });
    const rows = within(section).getAllByRole('listitem');
    expect(rows.map((r) => r.getAttribute('data-sub-task'))).toEqual(['ST-02', 'ST-03', 'ST-01']);
    expect(rows.map((r) => within(r).queryByText('parallel') !== null)).toEqual([true, true, false]);
    expect(rows[2]).toHaveTextContent('after ST-02, ST-03');
  });

  it('draws the sub tasks as a timeline whose notes and promoted targets link', async () => {
    const user = userEvent.setup();
    const ticket = makeTicket({
      ...RICH,
      subTasks: [
        { id: 'ST-01', subTask: 'Add the table', dependsOn: [], status: 'done', notes: 'see ADR-0001 and TASK-0002' },
        { id: 'ST-02', subTask: 'Write the tests', dependsOn: [], status: 'promoted to TASK-0002' },
      ],
    });
    const { dialog, nav, onOpenDocument, onToggleRow } = renderSheet(ticket, {
      openRows: new Set([subTaskRowKey(ticket.key, 'ST-01')]),
    });
    const section = within(dialog).getByRole('region', { name: 'Sub tasks' });
    expect(within(section).getByText('2 of 2 settled')).toBeInTheDocument();
    expect(within(section).getAllByRole('listitem')).toHaveLength(2);

    await user.click(
      within(section).getByRole('button', { name: 'promoted to TASK-0002 To review' }),
    );
    expect(nav.go).toHaveBeenCalledWith('TASK-0002');

    // The row is open because the page holds it open; activating it asks to toggle it.
    const row = within(section).getByRole('button', { name: /Add the table/ });
    expect(row).toHaveAttribute('aria-expanded', 'true');
    await user.click(row);
    expect(onToggleRow).toHaveBeenCalledWith(subTaskRowKey(ticket.key, 'ST-01'));
    const note = section.querySelector('[data-note]') as HTMLElement;
    await user.click(within(note).getByRole('button', { name: /ADR-0001/ }));
    expect(onOpenDocument).toHaveBeenCalledWith('ADR-0001');
    await user.click(within(note).getByRole('button', { name: 'TASK-0002 To review' }));
    expect(nav.go).toHaveBeenCalledTimes(2);
  });
});

describe('TicketSheet — front matter table', () => {
  it('shows slug, author and created in that order, without a header', () => {
    const { dialog } = renderSheet();
    const table = within(dialog).getByRole('region', { name: 'Front matter' });
    const keys = Array.from(table.querySelectorAll('dt')).map((d) => d.textContent);
    expect(keys).toEqual(['slug', 'author', 'created']);
    expect(Array.from(table.querySelectorAll('dd')).map((d) => d.textContent)).toEqual([
      'rich-ticket',
      'Ada Lovelace <ada@example.com>',
      '2026-12-29 09:00 (UTC+00:00)',
    ]);
    expect(table.querySelector('h3, th, summary, button')).toBeNull();
  });

  it('draws only the keys the ticket carries', () => {
    const { dialog } = renderSheet(makeTicket({ slug: 'only-slug', author: ' ' }));
    const table = within(dialog).getByRole('region', { name: 'Front matter' });
    expect(Array.from(table.querySelectorAll('dt')).map((d) => d.textContent)).toEqual(['slug']);
  });
});

describe('TicketSheet — approver and pull request', () => {
  it('shows the approver and the date of a ticket that has them', () => {
    renderSheet();
    expect(within(group('Approver')).getByText('Ada Lovelace <ada@example.com>')).toBeVisible();
    expect(within(group('Approver')).getByText('2026-12-30 10:00 (UTC+00:00)')).toBeVisible();
  });

  it('shows no approver for a ticket that carries none', () => {
    renderSheet({ ...RICH, approvedBy: undefined, approvedAt: undefined });
    expect(within(panel()).queryByRole('group', { name: 'Approver' })).toBeNull();
  });

  it('opens an http(s) pull request in a new tab, without an opener', () => {
    renderSheet();
    const link = within(group('Pull request')).getByRole('link');
    expect(link).toHaveAttribute('href', 'https://example.com/pr/9');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.example/pr', '42'])(
    'draws the pull request %s as text',
    (pr) => {
      renderSheet({ ...RICH, pr });
      expect(screen.queryByRole('link')).toBeNull();
      expect(within(group('Pull request')).getByText(pr)).toBeInTheDocument();
    },
  );
});

describe('TicketSheet — documents', () => {
  it('draws each cited document with its ID, name and status, opening it over the ticket', async () => {
    const { onOpenDocument } = renderSheet();
    const row = within(group('Derived from')).getByRole('button', { name: /PRD-0001/ });
    expect(row).toHaveTextContent('The product');
    expect(row.querySelector('.kd-status')).toHaveAttribute('title', 'review');
    expect(within(group('Planning')).getByRole('button')).toHaveTextContent('The planning');
    expect(within(group('Related ADRs')).getByRole('button')).toHaveTextContent('The decision');

    await userEvent.setup().click(row);
    expect(onOpenDocument).toHaveBeenCalledWith('PRD-0001');
  });

  it('shows only the status of an amended, superseded or deprecated document', () => {
    const { dialog } = renderSheet({
      ...RICH,
      hld: 'HLD-0001',
      derivedFrom: ['PRD-0001', 'PRD-0002'],
      relatedAdrs: ['ADR-0001'],
      cited: [
        CITED[0],
        { id: 'PRD-0001', name: 'The product', status: 'amended' },
        { id: 'PRD-0002', name: 'The old product', status: 'superseded' },
        { id: 'ADR-0001', name: 'The decision', status: 'deprecated' },
      ],
    });
    const statusOf = (label: string, id: RegExp) =>
      within(group(label)).getByRole('button', { name: id }).querySelector('.kd-status');
    for (const [label, id, status] of [
      ['Derived from', /PRD-0001/, 'amended'],
      ['Derived from', /PRD-0002/, 'superseded'],
      ['Related ADRs', /ADR-0001/, 'deprecated'],
    ] as const) {
      expect(statusOf(label, id)).toHaveAttribute('data-status', status);
      expect(statusOf(label, id)).toHaveTextContent(status);
    }
    expect(within(dialog).queryByText(/Corrected by|Replaced by|No longer true/)).toBeNull();
  });

  it('draws a document the ticket does not cite as plain text, never a control', () => {
    renderSheet();
    const derived = group('Derived from');
    expect(within(derived).queryByRole('button', { name: /FDD-0009/ })).toBeNull();
    expect(within(derived).getByText('FDD-0009').tagName).toBe('SPAN');
  });

  it('links a cited ID in the text, and leaves an unknown one as monospace text', async () => {
    const { dialog, onOpenDocument } = renderSheet({
      ...RICH,
      technicalNotes: [
        'Follows PRD-0001#FR-02 and ADR-0001, **firmly**, not PRD-0009 or `HLD-0001`.',
      ],
    });
    const notes = within(dialog).getByRole('heading', { name: 'Technical notes' })
      .parentElement as HTMLElement;
    const ref = within(notes).getByRole('button', { name: 'PRD-0001#FR-02' });
    expect(within(notes).getByRole('button', { name: 'ADR-0001' })).toBeInTheDocument();
    expect(notes.querySelector('strong')).toHaveTextContent('firmly');
    expect(within(notes).queryByRole('button', { name: 'PRD-0009' })).toBeNull();
    expect(within(notes).getByText('PRD-0009')).toHaveClass('font-mono');
    expect(notes.querySelector('code')).toHaveTextContent('HLD-0001');
    await userEvent.setup().click(ref);
    expect(onOpenDocument).toHaveBeenCalledWith('PRD-0001');
  });

  it('draws a criterion led by a requirement reference with its leading pill', async () => {
    const { dialog, onOpenDocument } = renderSheet();
    const first = within(criteriaList(dialog)).getAllByRole('listitem')[0];
    const pill = within(first).getByRole('button', { name: 'PRD-0001·FR-01' });
    expect(first).toHaveTextContent('1PRD-0001·FR-01 The opt-in is saved.');
    expect(first).not.toHaveTextContent('FR-01:');
    await userEvent.setup().click(pill);
    expect(onOpenDocument).toHaveBeenCalledWith('PRD-0001');
  });

  it('numbers the criteria with their count, and shows all over eight on demand', async () => {
    const many = Array.from({ length: 10 }, (_, i) => `Criterion ${i + 1}`);
    const { dialog } = renderSheet({ ...RICH, acceptanceCriteria: many });
    expect(within(dialog).getByRole('heading', { name: 'Acceptance criteria 10' })).toBeVisible();
    const list = criteriaList(dialog);
    expect(within(list).getAllByRole('listitem')).toHaveLength(8);
    await userEvent
      .setup()
      .click(within(dialog).getByRole('button', { name: 'Show all 10 criteria' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(within(dialog).queryByRole('button', { name: /Show all/ })).toBeNull();
  });
});

describe('TicketSheet — tickets', () => {
  it('draws a ticket on the board in the text as a chip with its status, opening it here', async () => {
    const { dialog, nav } = renderSheet();
    const what = within(dialog).getByText(/Per-channel opt-in/);
    const chip = within(what).getByRole('button', { name: /TASK-0002/ });
    expect(chip).toHaveAccessibleName('TASK-0002 To review');
    // A sighted reader gets the status in words from the tooltip, not the dot's colour alone.
    expect(chip).toHaveAttribute('title', 'Open TASK-0002 · To review');
    expect(chip.querySelector('.kd-status')).toHaveAttribute('data-status', 'To review');
    expect(chip.querySelector('.kd-status')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.setup().click(chip);
    expect(nav.go).toHaveBeenCalledWith('TASK-0002');
  });

  it('leaves a ticket key that is not on the board as plain monospace text', () => {
    const { dialog } = renderSheet({ ...RICH, why: 'Unlike TASK-0999.' });
    expect(within(dialog).queryByRole('button', { name: /TASK-0999/ })).toBeNull();
    expect(within(dialog).getAllByText('TASK-0999')[0]).toHaveClass('font-mono');
  });

  it('shows a red banner naming each blocking dependency with its status', async () => {
    const { nav } = renderSheet();
    const banner = screen.getByRole('note');
    expect(banner).toHaveTextContent('Blocked— waiting on');
    expect(banner.className).toContain('text-error');
    const chip = within(banner).getByRole('button', { name: /TASK-0002/ });
    expect(chip).toHaveTextContent('TASK-0002To review');
    // An off-board key never blocks.
    expect(within(banner).queryByText('TASK-0999')).toBeNull();
    await userEvent.setup().click(chip);
    expect(nav.go).toHaveBeenCalledWith('TASK-0002');
  });

  it('shows no banner when every dependency on the board is Done', () => {
    renderSheet(RICH, { tickets: [RICH, { ...DEP, status: 'Done' }] });
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('lists Depends on in order: on the board with name and status, off it as text', () => {
    renderSheet();
    const deps = group('Depends on');
    const row = within(deps).getByRole('button', { name: /TASK-0002/ });
    expect(row).toHaveTextContent('TASK-0002The dependencyTo review');
    expect(within(row).getByText('To review')).toHaveClass('text-error');
    expect(within(deps).getByText('TASK-0999').tagName).toBe('SPAN');
    expect(within(deps).getAllByRole('button')).toHaveLength(1);
  });

  it('colours a Done dependency green', () => {
    renderSheet(RICH, { tickets: [RICH, { ...DEP, status: 'Done' }] });
    expect(within(group('Depends on')).getByText('Done')).toHaveClass('text-success');
  });

  it('lists in Needed by every ticket on the board that depends on this one', async () => {
    const other = makeTicket({ key: 'TASK-0030', name: 'Also waits', dependsOn: ['TASK-0010'] });
    const { nav } = renderSheet(RICH, { tickets: [WAITER, RICH, other, DEP] });
    const rows = within(group('Needed by')).getAllByRole('button');
    expect(rows.map((r) => r.textContent)).toEqual([
      'TASK-0020Waits on richPending',
      'TASK-0030Also waitsPending',
    ]);
    await userEvent.setup().click(rows[0]);
    expect(nav.go).toHaveBeenCalledWith('TASK-0020');
  });

  it('draws no Needed by when nothing waits on the ticket', () => {
    renderSheet(RICH, { tickets: [RICH, DEP] });
    expect(within(panel()).queryByRole('group', { name: 'Needed by' })).toBeNull();
  });

  it('draws only bold, code, pills and chips; every other string is literal text', () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const { dialog } = renderSheet(
      makeTicket({
        name: hostile,
        what: `**${hostile}** and \`${hostile}\` [link](javascript:alert(1)) # heading`,
        acceptanceCriteria: [hostile],
        technicalNotes: [hostile],
        subTasks: [{ id: 'ST-01', subTask: hostile, dependsOn: [], status: hostile, notes: hostile }],
        slug: hostile,
      }),
    );
    expect(dialog.querySelector('img, a, script')).toBeNull();
    expect(dialog.querySelector('strong')).toHaveTextContent(hostile);
    expect(dialog.querySelector('p code')).toHaveTextContent(hostile);
    expect(within(dialog).getByText(/\[link\]\(javascript:alert\(1\)\) # heading/)).toBeVisible();
    expect(within(dialog).getAllByText(hostile).length).toBeGreaterThanOrEqual(5);
  });
});

describe('TicketSheet — header', () => {
  it('moves focus to Close when it opens', () => {
    renderSheet();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('closes on Escape, unless a sheet is open over it', () => {
    const { nav, unmount } = renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(nav.close).toHaveBeenCalledTimes(1);
    unmount();

    const covered = renderSheet(RICH, { covered: true });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(covered.nav.close).not.toHaveBeenCalled();
  });

  it('copies the page URL and says so for a moment', async () => {
    window.history.replaceState(null, '', '/shop/tickets?ticket=TASK-0010&doc=PRD-0001');
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(window.location.href);
    expect(screen.getByRole('button', { name: 'Link copied' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copy link' })).toBeVisible(), {
      timeout: 2500,
    });
  });

  it('says "Copy failed" when the clipboard refuses', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderSheet();
    await user.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('button', { name: 'Copy failed' })).toBeInTheDocument();
  });

  it('shows the trail and its position; Back and Forward follow what the history allows', async () => {
    const nav: SheetHistory = {
      ...fakeNav('TASK-0002'),
      history: ['TASK-0010', 'TASK-0002'],
      at: 1,
      canBack: true,
    };
    render(
      <TicketSheet
        ticket={DEP}
        tickets={[RICH, DEP]}
        nav={nav}
        onOpenDocument={vi.fn()}
        covered={false}
        gone={false}
        openRows={new Set()}
        onToggleRow={vi.fn()}
      />,
    );
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Ticket trail' });
    expect(within(trail).getByRole('button', { name: 'TASK-0002' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('button', { name: 'Forward' })).toBeDisabled();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(nav.back).toHaveBeenCalled();
    await user.click(within(trail).getByRole('button', { name: 'TASK-0010' }));
    expect(nav.jump).toHaveBeenCalledWith(0);
  });
});

describe('TicketSheet — live states', () => {
  function Host({
    ticket,
    tickets,
    gone = false,
  }: {
    ticket: BoardTicket;
    tickets: BoardTicket[];
    gone?: boolean;
  }) {
    return (
      <TicketSheet
        ticket={ticket}
        tickets={tickets}
        nav={fakeNav(ticket.key)}
        onOpenDocument={vi.fn()}
        covered={false}
        gone={gone}
        openRows={new Set()}
        onToggleRow={vi.fn()}
      />
    );
  }

  it('shows the status it had beside the new one', () => {
    const { rerender } = render(<Host ticket={RICH} tickets={[RICH, DEP]} />);
    expect(screen.queryByText(/^was /)).toBeNull();
    const moved = { ...RICH, status: 'To review' as const };
    rerender(<Host ticket={moved} tickets={[moved, DEP]} />);
    expect(screen.getByText('was In progress')).toBeInTheDocument();
  });

  it('replaces the cleared banner with "Unblocked — <key> is Done"', () => {
    const { rerender } = render(<Host ticket={RICH} tickets={[RICH, DEP]} />);
    expect(screen.getByRole('note')).toHaveTextContent('Blocked');
    rerender(<Host ticket={RICH} tickets={[RICH, { ...DEP, status: 'Done' }]} />);
    const note = screen.getByRole('note');
    expect(note).toHaveTextContent('Unblocked — TASK-0002 is Done');
    expect(note.className).toContain('text-success');
  });

  it('forgets "was" and "Unblocked" when another ticket is shown', () => {
    const { rerender } = render(<Host ticket={RICH} tickets={[RICH, DEP]} />);
    rerender(<Host ticket={RICH} tickets={[RICH, { ...DEP, status: 'Done' }]} />);
    const other = makeTicket({ key: 'TASK-0040', name: 'Other' });
    rerender(<Host ticket={other} tickets={[other, RICH]} />);
    expect(screen.queryByText(/Unblocked/)).toBeNull();
    expect(screen.queryByText(/^was /)).toBeNull();
  });

  it('warns when the ticket is no longer on the board', () => {
    render(<Host ticket={RICH} tickets={[DEP]} gone />);
    expect(screen.getByText('TASK-0010 is no longer on this board.')).toBeInTheDocument();
  });
});

describe('Inline — ticket keys link only where the ticket sheet asks', () => {
  it('leaves a ticket key as plain text without ticket links', () => {
    render(
      <p>
        <Inline text="See TASK-0002 and PRD-0001." known={new Set(['PRD-0001'])} onGo={vi.fn()} />
      </p>,
    );
    expect(screen.queryByRole('button', { name: /TASK-0002/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'PRD-0001' })).toBeInTheDocument();
    expect(screen.getByText(/See TASK-0002 and/)).toBeInTheDocument();
  });
});

// --- The sheets on the board, kept in the URL.

const docView = (id: string, text: string): ArtifactView => ({
  id,
  kind: id.slice(0, 3).toLowerCase(),
  type: 'feature',
  name: `Name of ${id}`,
  status: 'approved',
  openQuestions: 0,
  frontMatter: [{ key: 'id', values: [{ text: id }] }],
  sections: [{ heading: '1. Overview', blocks: [{ type: 'text', text }] }],
  known: ['PRD-0001', 'ADR-0001'],
});

function serveDocuments() {
  getArtifactMock.mockImplementation(async (_p, id) =>
    id === 'PRD-0001'
      ? { artifact: docView(id, 'Builds on ADR-0001 for TASK-0002.') }
      : id === 'ADR-0001'
        ? { artifact: docView(id, 'A decision.') }
        : {
            error:
              'The document could not be read: its file is missing or its front matter does not parse.',
          },
  );
}

const board = () => boardWith(RICH, DEP, WAITER);

describe('Board — the ticket sheet in the URL', () => {
  it('opens a card in the sheet with ?ticket=, one entry each for open and close', async () => {
    const user = userEvent.setup();
    render(<Board model={board()} project="shop" />);
    const before = window.history.length;
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('Rich ticket');
    expect(param('ticket')).toBe('TASK-0010');
    expect(window.history.length).toBe(before + 1);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(param('ticket')).toBeNull();
    expect(window.history.length).toBe(before + 2);
    // Focus is back on the card that opened it.
    expect(screen.getByRole('button', { name: /^TASK-0010/ })).toHaveFocus();
  });

  it('follows a ticket chip to that ticket, and the sheet Back returns', async () => {
    const user = userEvent.setup();
    render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(within(group('Depends on')).getByRole('button', { name: /TASK-0002/ }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('The dependency');
    expect(param('ticket')).toBe('TASK-0002');
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveAccessibleName('Rich ticket'));
    expect(param('ticket')).toBe('TASK-0010');
  });

  it('opens a cited document over the ticket with &doc=; Escape closes the top sheet only', async () => {
    serveDocuments();
    const user = userEvent.setup();
    render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    const pill = within(group('Derived from')).getByRole('button', { name: /PRD-0001/ });
    await user.click(pill);

    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs).toHaveLength(2);
    const docSheet = dialogs[1];
    expect(docSheet.className).toContain('w-[70%]');
    expect(param('ticket')).toBe('TASK-0010');
    expect(param('doc')).toBe('PRD-0001');
    expect(within(docSheet).getByRole('button', { name: 'Back to TASK-0010' })).toBeVisible();
    expect(within(docSheet).getByRole('button', { name: 'Close document' })).toHaveFocus();
    expect(
      await within(docSheet).findByRole('heading', { name: 'Name of PRD-0001' }),
    ).toBeVisible();
    // The document's body does not link ticket keys.
    expect(within(docSheet).queryByRole('button', { name: /TASK-0002/ })).toBeNull();
    expect(within(docSheet).getByRole('button', { name: 'ADR-0001' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(param('doc')).toBeNull();
    expect(param('ticket')).toBe('TASK-0010');
    expect(pill).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('lists the corrections of an amended document opened from the ticket, each a link', async () => {
    getArtifactMock.mockImplementation(async (_p, id) => ({
      artifact: {
        ...docView(id, 'Text.'),
        ...(id === 'PRD-0001'
          ? {
              status: 'amended',
              frontMatter: [
                {
                  key: 'amended_by',
                  values: [
                    { text: 'PRD-0002', id: 'PRD-0002', status: 'approved' },
                    { text: 'PRD-0003', id: 'PRD-0003', status: 'approved' },
                  ],
                },
              ],
            }
          : {}),
      },
    }));
    const user = userEvent.setup();
    render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(within(group('Derived from')).getByRole('button', { name: /PRD-0001/ }));
    const docSheet = screen.getAllByRole('dialog')[1];
    const note = await within(docSheet).findByRole('note');
    expect(note).toHaveTextContent('Corrected by');
    expect(
      within(note)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['PRD-0002', 'PRD-0003']);
    await user.click(within(note).getByRole('button', { name: 'PRD-0003' }));
    expect(await screen.findByRole('heading', { name: 'Name of PRD-0003' })).toBeVisible();
    expect(param('ticket')).toBe('TASK-0010');
    expect(param('doc')).toBe('PRD-0003');
  });

  it('returns from the document to the ticket as it was', async () => {
    serveDocuments();
    const many = { ...RICH, acceptanceCriteria: Array.from({ length: 9 }, (_, i) => `C${i}`) };
    const user = userEvent.setup();
    render(<Board model={boardWith(many, DEP)} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(screen.getByRole('button', { name: 'Show all 9 criteria' }));
    await user.click(within(group('Planning')).getByRole('button'));
    await user.click(screen.getByRole('button', { name: 'Back to TASK-0010' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(criteriaList(screen.getByRole('dialog')).children).toHaveLength(9);
  });

  it('shows the document error inside the document sheet', async () => {
    serveDocuments();
    const user = userEvent.setup();
    const ticket = {
      ...RICH,
      cited: [...CITED, { id: 'ADR-0015', name: 'Gone', status: 'approved' }],
      relatedAdrs: ['ADR-0015'],
    };
    render(<Board model={boardWith(ticket, DEP)} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(within(group('Related ADRs')).getByRole('button'));
    const docSheet = screen.getAllByRole('dialog')[1];
    expect(await within(docSheet).findByRole('alert')).toHaveTextContent(
      'The document could not be read',
    );
  });

  it('reopens the ticket and the document a pasted URL names, with no new entry', async () => {
    serveDocuments();
    window.history.replaceState(null, '', '/shop/tickets?ticket=TASK-0010&doc=PRD-0001');
    const before = window.history.length;
    render(
      <Board model={board()} project="shop" initialTicket="TASK-0010" initialDoc="PRD-0001" />,
    );
    const dialogs = screen.getAllByRole('dialog');
    expect(dialogs[0]).toHaveAccessibleName('Rich ticket');
    expect(
      await within(dialogs[1]).findByRole('heading', { name: 'Name of PRD-0001' }),
    ).toBeVisible();
    expect(window.history.length).toBe(before);
  });

  it.each(['TASK-0042', 'not-a-key'])(
    'opens nothing for %s, drops it from the URL without an entry, and warns',
    async (key) => {
      window.history.replaceState(null, '', `/shop/tickets?x=1&ticket=${key}&doc=PRD-0001`);
      const before = window.history.length;
      render(<Board model={board()} project="shop" initialTicket={key} initialDoc="PRD-0001" />);
      const warning = await screen.findByRole('alert');
      expect(warning).toHaveTextContent(
        `${key} is not on this board. It may have been removed, or the link is from another project.`,
      );
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(window.location.search).toBe('?x=1');
      expect(window.history.length).toBe(before);

      await userEvent.setup().click(within(warning).getByRole('button', { name: 'Dismiss' }));
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  it('shows the board alone for a document without a ticket, without a warning', () => {
    window.history.replaceState(null, '', '/shop/tickets?doc=PRD-0001');
    render(<Board model={board()} project="shop" initialDoc="PRD-0001" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(param('doc')).toBeNull();
  });

  it('keeps the sheet open in place on a live update', async () => {
    const user = userEvent.setup();
    const many = { ...RICH, acceptanceCriteria: Array.from({ length: 9 }, (_, i) => `C${i}`) };
    const { rerender } = render(<Board model={boardWith(many, DEP, WAITER)} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(screen.getByRole('button', { name: 'Show all 9 criteria' }));

    const moved = { ...many, status: 'To review' as const };
    rerender(<Board model={boardWith(moved, { ...DEP, status: 'Done' }, WAITER)} project="shop" />);
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('was In progress')).toBeInTheDocument();
    expect(within(sheet).getByRole('note')).toHaveTextContent('Unblocked — TASK-0002 is Done');
    expect(criteriaList(sheet).children).toHaveLength(9);
  });

  it('keeps the scroll position on a live update', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Board model={boardWith(RICH, DEP, WAITER)} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    const area = scrollArea(screen.getByRole('dialog'));
    area.scrollTop = 240;

    const moved = { ...RICH, status: 'To review' as const };
    rerender(<Board model={boardWith(moved, { ...DEP, status: 'Done' }, WAITER)} project="shop" />);
    expect(scrollArea(screen.getByRole('dialog'))).toBe(area);
    expect(area.scrollTop).toBe(240);
  });

  it('keeps the scroll position while a document opens over it and closes', async () => {
    serveDocuments();
    const user = userEvent.setup();
    render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    const area = scrollArea(screen.getByRole('dialog'));
    area.scrollTop = 180;

    await user.click(within(group('Derived from')).getByRole('button', { name: /PRD-0001/ }));
    await screen.findByRole('heading', { name: 'Name of PRD-0001' });
    expect(area.scrollTop).toBe(180);
    await user.click(screen.getByRole('button', { name: 'Back to TASK-0010' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(scrollArea(screen.getByRole('dialog'))).toBe(area);
    expect(area.scrollTop).toBe(180);
  });

  it('lets the page scroll again when one history step closes both sheets', async () => {
    serveDocuments();
    const user = userEvent.setup();
    const before = window.history.state;
    render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(within(group('Derived from')).getByRole('button', { name: /PRD-0001/ }));
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
    expect(document.documentElement.style.overflow).toBe('hidden');

    // A jump straight back to the entry with no sheet, as history.go(-2) makes.
    act(() => {
      window.history.replaceState(before, '', '/shop/tickets');
      window.dispatchEvent(new PopStateEvent('popstate', { state: before }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('keeps a sub task row open per ticket while the page lives, and per board', async () => {
    serveDocuments();
    const user = userEvent.setup();
    const isOpen = () =>
      within(screen.getAllByRole('dialog')[0])
        .getByRole('button', { name: /Add the table/ })
        .getAttribute('aria-expanded');
    const view = render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(screen.getByRole('button', { name: /Add the table/ }));
    expect(isOpen()).toBe('true');

    // Another ticket, then back.
    await user.click(within(group('Depends on')).getByRole('button', { name: /TASK-0002/ }));
    expect(screen.getByRole('dialog')).toHaveAccessibleName('The dependency');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveAccessibleName('Rich ticket'));
    expect(isOpen()).toBe('true');

    // A document over it, then back.
    await user.click(within(group('Planning')).getByRole('button'));
    await user.click(screen.getByRole('button', { name: 'Back to TASK-0010' }));
    expect(isOpen()).toBe('true');

    // Closed and opened again.
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    expect(isOpen()).toBe('true');

    // Another board in its own page starts with every row closed.
    view.unmount();
    window.history.replaceState(null, '', '/other/tickets');
    render(<Board model={board()} project="other" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    expect(isOpen()).toBe('false');
  });

  it('keeps the sheet open with a warning when its ticket leaves the board live', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    rerender(<Board model={boardWith(DEP, WAITER)} project="shop" />);
    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveAccessibleName('Rich ticket');
    expect(within(sheet).getByText('TASK-0010 is no longer on this board.')).toBeInTheDocument();
    expect(param('ticket')).toBe('TASK-0010');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('changes nothing: no form or field anywhere on the sheets', async () => {
    serveDocuments();
    const user = userEvent.setup();
    const { container } = render(<Board model={board()} project="shop" />);
    await user.click(screen.getByRole('button', { name: /^TASK-0010/ }));
    await user.click(within(group('Derived from')).getByRole('button', { name: /PRD-0001/ }));
    await act(async () => {});
    expect(container.ownerDocument.querySelector('form, input, textarea, select')).toBeNull();
  });
});
