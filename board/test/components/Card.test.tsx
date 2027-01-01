// @vitest-environment jsdom

// Card + ticket sheet tests. The card FACE shows only identity (key + name) and a few
// tags (HLD, segmented sub task progress, the dependency badge in each of its states);
// everything heavier is read in the Board-level ticket sheet opened on click. Covers
// absence-renders-nothing, keyboard operability, the sub task timeline in the sheet,
// and the scheme allow-list of the pull request link.
//
// The sheet is hosted by <Board> (it holds the sheet's history and mounts the one
// sheet), so sheet behavior is asserted through a full Board render + a click,
// while the card face is asserted in isolation via `renderCard`.

import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
    { id: 'ST-01', subTask: 'Add the table', dependsOn: [], status: 'done', notes: 'backend/migrations/' },
    { id: 'ST-02', subTask: 'Build the screen', dependsOn: ['ST-01'], status: 'in progress' },
    { id: 'ST-03', subTask: 'Write the tests', dependsOn: ['ST-02'], status: 'promoted to TASK-0051' },
    { id: 'ST-04', subTask: 'Wire the route', dependsOn: ['ST-03'], status: 'todo' },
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
  it('shows key, name, the HLD and the sub task progress as one segment per sub task', () => {
    renderCard(RICH);
    const face = screen.getByRole('button');

    expect(within(face).getByText('TASK-0050')).toBeInTheDocument();
    expect(within(face).getByText('Rich ticket')).toBeInTheDocument();
    expect(within(face).getByText('HLD-0001')).toBeInTheDocument();
    // done and promoted both count as settled: 2 of 4
    expect(within(face).getByText('2/4')).toBeInTheDocument();
    expect(face.querySelector('progress')).toBeNull();
    const segments = face.querySelector('[data-segments]') as HTMLElement;
    expect(segments).toHaveAttribute('aria-hidden', 'true');
    // Coloured as the timeline's markers, in the order of its rows.
    expect(Array.from(segments.children).map((s) => s.getAttribute('data-tone'))).toEqual([
      'done',
      'progress',
      'promoted',
      'todo',
    ]);
    expect(Array.from(segments.children).map((s) => s.className.match(/bg-\S+/)?.[0])).toEqual([
      'bg-success',
      'bg-info',
      'bg-primary',
      'bg-base-300',
    ]);
    expect(segments.parentElement).toHaveAttribute('title', '2 of 4 sub tasks settled');
  });

  it('counts a sub task as settled when it is done or promoted', () => {
    expect(settledSubTasks(RICH)).toBe(2);
    expect(settledSubTasks(makeTicket())).toBe(0);
  });

  it('counts a bare "promoted to" as settled, as the sheet does', () => {
    const ticket = makeTicket({
      subTasks: [
        { id: 'ST-01', subTask: 'Moved', dependsOn: [], status: 'promoted to' },
        { id: 'ST-02', subTask: 'Odd word', dependsOn: [], status: 'blocked' },
      ],
    });
    expect(settledSubTasks(ticket)).toBe(1);
    renderCard(ticket);
    const face = screen.getByRole('button');
    expect(within(face).getByText('1/2')).toBeInTheDocument();
    const tones = Array.from(face.querySelector('[data-segments]')!.children).map((s) =>
      s.getAttribute('data-tone'),
    );
    expect(tones).toEqual(['promoted', 'todo']);
  });

  it('draws the segments in the order of the timeline rows, not of the table', async () => {
    const ticket = makeTicket({
      subTasks: [
        { id: 'ST-01', subTask: 'Last', dependsOn: ['ST-03'], status: 'todo' },
        { id: 'ST-02', subTask: 'First', dependsOn: [], status: 'done' },
        { id: 'ST-03', subTask: 'Middle', dependsOn: ['ST-02'], status: 'in progress' },
      ],
    });
    const tonesIn = (el: HTMLElement) =>
      Array.from(el.querySelector('[data-segments]')!.children).map((s) =>
        s.getAttribute('data-tone'),
      );
    renderCard(ticket);
    expect(tonesIn(screen.getByRole('button'))).toEqual(['done', 'progress', 'todo']);
    expect(screen.getByText('1/3')).toBeInTheDocument();
    cleanup();

    const dialog = await openModal(ticket);
    expect(tonesIn(dialog)).toEqual(['done', 'progress', 'todo']);
    expect(within(dialog).getByText('1 of 3 settled')).toBeInTheDocument();
  });

  it('keeps every heavy field OFF the card face', () => {
    renderCard(RICH);
    const face = screen.getByRole('button');

    expect(within(face).queryByText('Per-channel opt-in.')).toBeNull();
    expect(within(face).queryByText('Criterion A')).toBeNull();
    expect(within(face).queryByText('Add the table')).toBeNull();
    expect(within(face).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders no tag at all for a ticket with nothing to tag', () => {
    renderCard(makeTicket());
    const face = screen.getByRole('button');
    expect(face.querySelector('[data-badge]')).toBeNull();
    expect(face.querySelector('[data-segments]')).toBeNull();
    expect(within(face).queryByText(/after|Blocked/)).toBeNull();
    expect(face).toHaveAccessibleName('TASK-0001 A ticket name');
  });

  it('is a native button, so it opens from the keyboard', async () => {
    const user = userEvent.setup();
    render(<Board model={boardWith(RICH)} />);
    screen.getByRole('button', { name: /TASK-0050/ }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Card face — the dependency badge', () => {
  const PENDING = makeTicket({ key: 'TASK-0002', name: 'Pending dep', status: 'Pending' });
  const IN_PROGRESS = makeTicket({ key: 'TASK-0003', name: 'Working dep', status: 'In progress' });
  const DONE_A = makeTicket({ key: 'TASK-0004', name: 'Done dep', status: 'Done' });
  const DONE_B = makeTicket({ key: 'TASK-0005', name: 'Done dep too', status: 'Done' });

  function cardWaitingOn(dependsOn: string[], board: ReturnType<typeof makeTicket>[]) {
    const ticket = makeTicket({ key: 'TASK-0010', name: 'Waiter', dependsOn });
    renderCard(ticket, { board: [ticket, ...board] });
    const face = screen.getByRole('button');
    return { face, badge: face.querySelector<HTMLElement>('[data-badge]') };
  }

  it('one blocking dependency: red "Blocked by <key>" with a lock and its status dot', () => {
    const { face, badge } = cardWaitingOn(['TASK-0003'], [IN_PROGRESS]);
    expect(badge).toHaveAttribute('data-badge', 'blocked');
    expect(badge).toHaveTextContent(/^Blocked by TASK-0003$/);
    expect(badge!.className).toMatch(/text-error/);
    expect(badge!.querySelector('[data-icon="lock"]')).not.toBeNull();
    expect(badge!.querySelector('.kd-status')).toHaveAttribute('data-status', 'In progress');
    // The status is named in words in the tooltip and the name, not only by the dot.
    expect(badge).toHaveAttribute('title', 'Waiting on TASK-0003 (In progress)');
    expect(face).toHaveAccessibleName('TASK-0010 Waiter, blocked by TASK-0003 (In progress)');
  });

  it('two or more blocking: "Blocked by N tickets" with no dot, the keys in the tooltip', () => {
    const { face, badge } = cardWaitingOn(['TASK-0002', 'TASK-0003'], [PENDING, IN_PROGRESS]);
    expect(badge).toHaveAttribute('data-badge', 'blocked');
    expect(badge).toHaveTextContent(/^Blocked by 2 tickets$/);
    expect(badge!.querySelector('[data-icon="lock"]')).not.toBeNull();
    expect(badge!.querySelector('.kd-status')).toBeNull();
    expect(badge).toHaveAttribute('title', 'Waiting on TASK-0002 (Pending), TASK-0003 (In progress)');
    expect(face).toHaveAccessibleName(
      'TASK-0010 Waiter, blocked by TASK-0002 (Pending), TASK-0003 (In progress)',
    );
  });

  it('blocks on the not-Done dependencies only; a duplicate key counts once', () => {
    const { face, badge } = cardWaitingOn(
      ['TASK-0004', 'TASK-0003', 'TASK-0999', 'TASK-0003'],
      [DONE_A, IN_PROGRESS],
    );
    expect(badge).toHaveTextContent(/^Blocked by TASK-0003$/);
    expect(badge).toHaveAttribute('title', 'Waiting on TASK-0003 (In progress)');
    expect(face).toHaveAccessibleName('TASK-0010 Waiter, blocked by TASK-0003 (In progress)');
  });

  it('every dependency Done on the board: neutral "after <keys>" with a green check', () => {
    const { face, badge } = cardWaitingOn(['TASK-0004', 'TASK-0005'], [DONE_A, DONE_B]);
    expect(badge).toHaveAttribute('data-badge', 'cleared');
    expect(badge).toHaveTextContent(/^after TASK-0004, TASK-0005$/);
    expect(badge!.className).not.toMatch(/error|dashed/);
    expect(badge!.querySelector('[data-icon="check"]')).toHaveClass('text-success');
    expect(badge!.querySelector('[data-icon="lock"]')).toBeNull();
    expect(face).toHaveAccessibleName('TASK-0010 Waiter');
  });

  it('a dependency off the board: dashed neutral "after <key>", no check, never red', () => {
    const { face, badge } = cardWaitingOn(['TASK-0042'], []);
    expect(badge).toHaveAttribute('data-badge', 'off-board');
    expect(badge).toHaveTextContent(/^after TASK-0042$/);
    expect(badge!.className).toMatch(/border-dashed/);
    expect(badge!.className).not.toMatch(/error/);
    expect(badge!.querySelector('svg')).toBeNull();
    expect(face).toHaveAccessibleName('TASK-0010 Waiter');
  });

  it('off the board beside one Done on it: still dashed, with no check', () => {
    const { badge } = cardWaitingOn(['TASK-0004', 'TASK-0042'], [DONE_A]);
    expect(badge).toHaveAttribute('data-badge', 'off-board');
    expect(badge).toHaveTextContent(/^after TASK-0004, TASK-0042$/);
    expect(badge!.querySelector('[data-icon="check"]')).toBeNull();
  });

  it('no dependencies: no badge', () => {
    const { badge } = cardWaitingOn([], [PENDING]);
    expect(badge).toBeNull();
  });

  it('draws every badge and segment in theme tokens, so the dark theme recolours them', () => {
    const board = [PENDING, IN_PROGRESS, DONE_A];
    const tickets = [
      makeTicket({ key: 'TASK-0011', dependsOn: ['TASK-0003'], subTasks: RICH.subTasks }),
      makeTicket({ key: 'TASK-0012', dependsOn: ['TASK-0002', 'TASK-0003'] }),
      makeTicket({ key: 'TASK-0013', dependsOn: ['TASK-0004'] }),
      makeTicket({ key: 'TASK-0014', dependsOn: ['TASK-0042'] }),
    ];
    for (const ticket of tickets) renderCard(ticket, { board });
    const painted = document.querySelectorAll<HTMLElement>('[data-badge], [data-badge] *, [data-tone]');
    expect(painted.length).toBeGreaterThan(0);
    for (const el of painted) {
      // No inline colour and no arbitrary colour value: only daisyUI theme tokens.
      expect(el.getAttribute('style')).toBeNull();
      const colours = (el.getAttribute('class') ?? '')
        .split(/\s+/)
        .filter((c) => /^(bg|text|border)-/.test(c) && !/^text-\[|^border-dashed$/.test(c));
      for (const c of colours) {
        expect(c).toMatch(/^(bg|text|border)-(error|success|info|primary|base-\d+|base-content)(\/\d+)?$/);
      }
    }
  });

  it('keeps the badge inside the one button, never its own control', () => {
    const ticket = makeTicket({ key: 'TASK-0010', name: 'Waiter', dependsOn: ['TASK-0003'] });
    const { container } = renderCard(ticket, { board: [ticket, IN_PROGRESS] });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button').querySelector('[data-badge]')).not.toBeNull();
    expect(container.querySelectorAll('a, [tabindex]')).toHaveLength(0);
  });

  it('reads the board on the page: a blocked card names its blocker and stays in its column', () => {
    const dep = makeTicket({ key: 'TASK-0002', name: 'Base', status: 'To review' });
    const waiter = makeTicket({ key: 'TASK-0010', name: 'Waiter', dependsOn: ['TASK-0002'] });
    render(<Board model={boardWith(dep, waiter)} />);
    const pending = screen.getByRole('group', { name: 'Pending' });
    expect(
      within(pending).getByRole('button', {
        name: 'TASK-0010 Waiter, blocked by TASK-0002 (To review)',
      }),
    ).toBeInTheDocument();
  });
});

describe('Ticket sheet — opens on card click and shows the ticket whole', () => {
  it('has no dialog until the card is clicked, then shows every section', async () => {
    const dialog = await openModal();

    // The key heads the title block and is the one step of the trail.
    expect(within(dialog).getAllByText('TASK-0050')).toHaveLength(2);
    expect(within(dialog).getByRole('heading', { name: 'Rich ticket' })).toBeInTheDocument();
    expect(within(dialog).getByText('Per-channel opt-in.')).toBeInTheDocument();
    expect(within(dialog).getByText('Users want fewer notifications.')).toBeInTheDocument();
    for (const text of [
      'HLD-0001',
      '1196',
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
      'In scope',
      'Out of scope',
      'Acceptance criteria 2',
      'Sub tasks',
      'Technical notes',
    ]) {
      expect(within(dialog).getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    const details = within(dialog).getByRole('complementary', { name: 'Ticket details' });
    for (const label of [
      'Approver',
      'Planning',
      'Depends on',
      'Derived from',
      'Related ADRs',
      'Pull request',
      'Work item',
      'Iteration',
    ]) {
      expect(within(details).getByRole('group', { name: label })).toBeInTheDocument();
    }
    expect(within(dialog).getByRole('link')).toHaveAttribute('href', 'https://example.com/pr/9');
  });

  it('draws the sub tasks as a timeline, one marker per sub task in table order', async () => {
    const dialog = await openModal();
    const section = within(dialog).getByRole('region', { name: 'Sub tasks' });
    const rows = within(section).getAllByRole('listitem');

    expect(rows.map((r) => r.getAttribute('data-sub-task'))).toEqual([
      'ST-01',
      'ST-02',
      'ST-03',
      'ST-04',
    ]);
    expect(rows.map((r) => within(r).getByRole('img').getAttribute('aria-label'))).toEqual([
      'done',
      'in progress',
      'promoted',
      'todo',
    ]);
    expect(within(section).getByText('2 of 4 settled')).toBeInTheDocument();
    expect(rows[0]).toHaveTextContent('backend/migrations/');
    expect(rows[2]).toHaveTextContent('promoted to TASK-0051');
  });

  it('shows who approved the ticket and when', async () => {
    const dialog = await openModal();
    const group = within(dialog).getByRole('group', { name: 'Approver' });
    expect(within(group).getByText('Ada Lovelace <ada@example.com>')).toBeInTheDocument();
    expect(within(group).getByText('2026-12-30 10:00 (UTC+00:00)')).toBeInTheDocument();
  });

  it('shows no approver for a ticket that has none', async () => {
    const dialog = await openModal(makeTicket({ key: 'TASK-0060', name: 'Unapproved' }));
    expect(within(dialog).queryByRole('group', { name: 'Approver' })).toBeNull();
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
    expect(within(dialog).queryByRole('complementary')).toBeNull();
    expect(within(dialog).queryByRole('link')).toBeNull();
  });

  it('labels the dialog by its ticket name (aria-labelledby)', async () => {
    const dialog = await openModal();
    expect(dialog).toHaveAttribute('aria-labelledby', 'ticket-sheet-title');
    expect(dialog).toHaveAccessibleName('Rich ticket');
  });

  it('closes when the ✕ button is clicked (dialog removed from the DOM)', async () => {
    const user = userEvent.setup();
    render(<Board model={boardWith(RICH)} />);
    await user.click(screen.getByRole('button', { name: /TASK-0050/ }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Ticket sheet — the pull request link', () => {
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
    const group = within(dialog).getByRole('group', { name: 'Pull request' });
    expect(within(group).getByText('42')).toBeInTheDocument();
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
        subTasks: [{ id: 'ST-01', subTask: hostile, dependsOn: [], status: hostile }],
      }),
    );
    expect(dialog.querySelector('img')).toBeNull();
    expect(within(dialog).getAllByText(hostile).length).toBeGreaterThanOrEqual(3);
  });
});

describe('Ticket sheet — dependency navigation (follow a ticket, then Back)', () => {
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

  const sheet = () => screen.getByRole('dialog');
  const dependsOn = () => within(sheet()).getByRole('group', { name: 'Depends on' });
  const heading = () => within(sheet()).getByRole('heading', { level: 2 }).textContent;

  beforeEach(() => {
    window.history.replaceState(null, '', '/shop/tickets');
  });

  /** Render the whole board and open A's sheet. */
  async function openParent() {
    const user = userEvent.setup();
    render(<Board model={boardWith(A, B, C)} />);
    await user.click(screen.getByRole('button', { name: /TASK-0100/ }));
    return user;
  }

  it('renders a dependency on the board as a link and an off-board one as plain text', async () => {
    await openParent();
    expect(within(dependsOn()).getByRole('button', { name: /TASK-0101/ })).toBeInTheDocument();
    expect(within(dependsOn()).queryByRole('button', { name: /TASK-0999/ })).toBeNull();
    expect(within(dependsOn()).getByText('TASK-0999')).toBeInTheDocument();
    // At the start of the trail there is nothing to go back to.
    expect(within(sheet()).getByRole('button', { name: 'Back' })).toBeDisabled();
  });

  it('follows A → B → C, then walks Back to the original ticket', async () => {
    const user = await openParent();
    expect(heading()).toBe('Parent');

    await user.click(within(dependsOn()).getByRole('button', { name: /TASK-0101/ }));
    expect(heading()).toBe('Child');
    await user.click(within(dependsOn()).getByRole('button', { name: /TASK-0102/ }));
    expect(heading()).toBe('Grandchild');

    await user.click(within(sheet()).getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(heading()).toBe('Child'));
    await user.click(within(sheet()).getByRole('button', { name: 'Back' }));
    await waitFor(() => expect(heading()).toBe('Parent'));
    expect(within(sheet()).getByRole('button', { name: 'Back' })).toBeDisabled();
  });

  it('opening a fresh card starts a new trail (no stale Back)', async () => {
    const user = await openParent();
    await user.click(within(dependsOn()).getByRole('button', { name: /TASK-0101/ }));
    await user.click(within(sheet()).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    // Re-open C directly from its card — a new trail, so nothing to go back to.
    await user.click(screen.getByRole('button', { name: /TASK-0102/ }));
    expect(heading()).toBe('Grandchild');
    expect(within(sheet()).getByRole('button', { name: 'Back' })).toBeDisabled();
    expect(within(sheet()).getByText('1 / 1')).toBeInTheDocument();
  });
});
