// @vitest-environment jsdom

// Card + TicketModal tests. The card FACE shows only identity (key + name) and a few
// tags (HLD, dependency count, sub task progress); everything heavier is read in the
// Board-level modal opened on click. Covers absence-renders-nothing, keyboard
// operability, the sub task list, and the scheme allow-list of the pull request link.
//
// The modal is owned by <Board> (it holds the single selection state and mounts the
// one dialog), so modal behavior is asserted through a full Board render + a click,
// while the card face is asserted in isolation via `renderCard`.

import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Board } from '@/app/components/Board';
import { settledSubTasks } from '@/app/components/Card';
import { boardWith, makeTicket, renderCard } from './fixtures';

afterEach(cleanup);

const RICH = makeTicket({
  key: 'TASK-0050',
  name: 'Rich ticket',
  status: 'In progress',
  hld: 'HLD-0001',
  dependsOn: ['TASK-0002', 'TASK-0003'],
  derivedFrom: ['PRD-0003', 'FDD-0002'],
  relatedAdrs: ['ADR-0007'],
  what: 'Per-channel opt-in.',
  why: 'Users want fewer notifications.',
  inScope: ['Opt-in per channel'],
  outOfScope: ['Quiet hours'],
  acceptanceCriteria: ['Criterion A', 'Criterion B'],
  subTasks: [
    { id: 'ST-01', subTask: 'Add the table', status: 'done', notes: 'backend/migrations/' },
    { id: 'ST-02', subTask: 'Build the screen', status: 'in progress' },
    { id: 'ST-03', subTask: 'Write the tests', status: 'promoted to TASK-0051' },
    { id: 'ST-04', subTask: 'Wire the route', status: 'todo' },
  ],
  technicalNotes: ['Pattern: preferences module'],
  pr: 'https://example.com/pr/9',
  workItem: 1196,
  iteration: 'Sprint 12',
  approvedBy: 'Ada Lovelace <ada@example.com>',
  approvedAt: '2026-12-30 10:00 (UTC+00:00)',
});

/** Render a one-ticket Board, click the card, and return the opened dialog. */
async function openModal(ticket = RICH): Promise<HTMLElement> {
  const user = userEvent.setup();
  render(<Board model={boardWith(ticket)} />);
  await user.click(screen.getByRole('button', { name: new RegExp(ticket.key) }));
  return screen.getByRole('dialog');
}

describe('Card face — identity and tags only', () => {
  it('shows key, name, the HLD, the tickets it waits for and the sub task progress', () => {
    renderCard(RICH);
    const face = screen.getByRole('button');

    expect(within(face).getByText('TASK-0050')).toBeInTheDocument();
    expect(within(face).getByText('Rich ticket')).toBeInTheDocument();
    expect(within(face).getByText('HLD-0001')).toBeInTheDocument();
    expect(within(face).getByText(RICH.dependsOn.join(', '))).toBeInTheDocument();
    // done and promoted both count as settled: 2 of 4
    expect(within(face).getByText('2/4')).toBeInTheDocument();
    const bar = face.querySelector('progress');
    expect(bar).toHaveAttribute('value', '2');
    expect(bar).toHaveAttribute('max', '4');
    // The button is named by its ticket alone, not by the tickets it waits for.
    expect(face).toHaveAccessibleName(`${RICH.key} ${RICH.name}`);
  });

  it('counts a sub task as settled when it is done or promoted', () => {
    expect(settledSubTasks(RICH)).toBe(2);
    expect(settledSubTasks(makeTicket())).toBe(0);
  });

  it('keeps every heavy field OFF the card face', () => {
    renderCard(RICH);
    const face = screen.getByRole('button');

    expect(within(face).queryByText('Per-channel opt-in.')).toBeNull();
    expect(within(face).queryByText('Criterion A')).toBeNull();
    expect(within(face).queryByText('TASK-0002')).toBeNull();
    expect(within(face).queryByText('Add the table')).toBeNull();
    expect(within(face).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders no tag at all for a ticket with nothing to tag', () => {
    renderCard(makeTicket());
    const face = screen.getByRole('button');
    expect(face.querySelectorAll('.badge')).toHaveLength(0);
    expect(within(face).queryByText(/after/)).toBeNull();
    expect(face.querySelector('progress')).toBeNull();
  });

  it('is a native button, so it opens from the keyboard', async () => {
    const user = userEvent.setup();
    render(<Board model={boardWith(RICH)} />);
    screen.getByRole('button', { name: /TASK-0050/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('TicketModal — opens on card click and shows the ticket whole', () => {
  it('has no dialog until the card is clicked, then shows every section', async () => {
    const dialog = await openModal();

    expect(within(dialog).getByText('TASK-0050')).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Rich ticket' })).toBeInTheDocument();
    expect(within(dialog).getByText('Per-channel opt-in.')).toBeInTheDocument();
    expect(within(dialog).getByText('Users want fewer notifications.')).toBeInTheDocument();
    for (const text of [
      'HLD-0001',
      'work item 1196',
      'Sprint 12',
      'TASK-0002',
      'TASK-0003',
      'PRD-0003',
      'FDD-0002',
      'ADR-0007',
      'Opt-in per channel',
      'Quiet hours',
      'Criterion A',
      'Criterion B',
      'Pattern: preferences module',
    ]) {
      expect(within(dialog).getByText(text)).toBeInTheDocument();
    }
    for (const heading of [
      'Depends on',
      'Derived from',
      'Related ADRs',
      'In scope',
      'Out of scope',
      'Acceptance criteria',
      'Sub tasks',
      'Technical notes',
      'Approved by',
    ]) {
      expect(within(dialog).getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    expect(within(dialog).getByRole('link')).toHaveAttribute('href', 'https://example.com/pr/9');
  });

  it('lists each sub task with its ID, where it stands and its notes', async () => {
    const dialog = await openModal();
    const section = within(dialog).getByRole('heading', { name: 'Sub tasks' })
      .parentElement as HTMLElement;
    const rows = within(section).getAllByRole('listitem');

    expect(rows.map((r) => r.textContent)).toEqual([
      'ST-01Add the tabledonebackend/migrations/',
      'ST-02Build the screenin progress',
      'ST-03Write the testspromoted to TASK-0051',
      'ST-04Wire the routetodo',
    ]);
    expect(within(rows[0]).getByText('done').className).toContain('badge-success');
    expect(within(rows[1]).getByText('in progress').className).toContain('badge-info');
    expect(within(rows[2]).getByText('promoted to TASK-0051').className).toContain('badge-ghost');
  });

  it('shows who approved the ticket and when', async () => {
    const dialog = await openModal();
    const section = within(dialog).getByRole('heading', { name: 'Approved by' })
      .parentElement as HTMLElement;
    expect(within(section).getByText('Ada Lovelace <ada@example.com>')).toBeInTheDocument();
    expect(within(section).getByText('2026-12-30 10:00 (UTC+00:00)')).toBeInTheDocument();
  });

  it('shows no approver for a ticket that has none', async () => {
    const dialog = await openModal(makeTicket({ key: 'TASK-0060', name: 'Unapproved' }));
    expect(within(dialog).queryByRole('heading', { name: 'Approved by' })).toBeNull();
    expect(within(dialog).queryByText(/<.+@.+>/)).toBeNull();
  });

  it('omits every section the ticket has nothing for', async () => {
    const dialog = await openModal(
      makeTicket({
        derivedFrom: [],
        what: '',
        why: ' ',
        inScope: [],
        acceptanceCriteria: [],
      }),
    );
    expect(within(dialog).queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(within(dialog).queryByRole('link')).toBeNull();
    expect(within(dialog).queryByText(/work item/)).toBeNull();
  });

  it('labels the dialog by its ticket name (aria-labelledby)', async () => {
    const dialog = await openModal();
    expect(dialog).toHaveAttribute('aria-labelledby', 'modal-title-TASK-0050');
    const heading = within(dialog).getByRole('heading', { name: 'Rich ticket' });
    expect(heading).toHaveAttribute('id', 'modal-title-TASK-0050');
  });

  it('closes when the ✕ button is clicked (dialog removed from the DOM)', async () => {
    const user = userEvent.setup();
    render(<Board model={boardWith(RICH)} />);
    await user.click(screen.getByRole('button', { name: /TASK-0050/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('TicketModal — the pull request link', () => {
  it.each(['javascript:alert(1)', 'data:text/html,x', '//evil.example/pr', 'file:///etc/passwd'])(
    'never renders %s as a link',
    async (pr) => {
      const dialog = await openModal(makeTicket({ pr }));
      expect(within(dialog).queryByRole('link')).toBeNull();
    },
  );

  it('shows a pull request that is only a number as text', async () => {
    const dialog = await openModal(makeTicket({ pr: '42' }));
    expect(within(dialog).queryByRole('link')).toBeNull();
    expect(within(dialog).getByText('PR 42')).toBeInTheDocument();
  });

  it('opens an http(s) pull request in a new tab, without an opener', async () => {
    const dialog = await openModal(makeTicket({ pr: 'https://example.com/pr/1' }));
    const link = within(dialog).getByRole('link');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('strings are text, never markup', () => {
  it('renders a hostile name, criterion and sub task as literal text', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const dialog = await openModal(
      makeTicket({
        name: hostile,
        acceptanceCriteria: [hostile],
        subTasks: [{ id: 'ST-01', subTask: hostile, status: hostile }],
      }),
    );
    expect(dialog.querySelector('img')).toBeNull();
    expect(within(dialog).getAllByText(hostile).length).toBeGreaterThanOrEqual(3);
  });
});

describe('TicketModal — dependency navigation (recursive drill-down + Back)', () => {
  // A → B → C chain (each depends on the next); A also lists an off-board dep.
  const A = makeTicket({
    key: 'TASK-0100',
    name: 'Parent',
    status: 'Pending',
    dependsOn: ['TASK-0101', 'TASK-0999'], // 101 is on-board, 999 is not
  });
  const B = makeTicket({
    key: 'TASK-0101',
    name: 'Child',
    status: 'To review',
    dependsOn: ['TASK-0102'],
  });
  const C = makeTicket({ key: 'TASK-0102', name: 'Grandchild', status: 'Done' });

  /** Render the whole board and open A's modal. */
  async function openParent() {
    const user = userEvent.setup();
    render(<Board model={boardWith(A, B, C)} />);
    await user.click(screen.getByRole('button', { name: /TASK-0100/ }));
    return user;
  }

  it('renders a resolvable dependency as a link and an off-board one as plain text', async () => {
    await openParent();
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).getByRole('button', { name: 'TASK-0101' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'TASK-0999' })).toBeNull();
    expect(within(dialog).getByText('TASK-0999')).toBeInTheDocument();
    // At the root of the stack there is no Back control yet.
    expect(within(dialog).queryByRole('button', { name: '← Back' })).toBeNull();
  });

  it('drills A → B → C, then walks Back to the original ticket', async () => {
    const user = await openParent();
    const heading = () =>
      within(screen.getByRole('dialog')).getByRole('heading', { level: 2 }).textContent;

    expect(heading()).toBe('Parent');

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'TASK-0101' }));
    expect(heading()).toBe('Child');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'TASK-0102' }));
    expect(heading()).toBe('Grandchild');

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '← Back' }));
    expect(heading()).toBe('Child');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '← Back' }));
    expect(heading()).toBe('Parent');
    // Back control is gone again at the root.
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: '← Back' })).toBeNull();
  });

  it('opening a fresh card starts a new stack (no stale Back)', async () => {
    const user = await openParent();
    // Drill one level in, then close.
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'TASK-0101' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '← Back' }));
    await user.click(screen.getAllByRole('button', { name: 'Close' })[0]);
    expect(screen.queryByRole('dialog')).toBeNull();

    // Re-open C directly from its card — a fresh stack, so no Back control.
    await user.click(screen.getByRole('button', { name: /TASK-0102/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveTextContent('Grandchild');
    expect(within(dialog).queryByRole('button', { name: '← Back' })).toBeNull();
  });
});
