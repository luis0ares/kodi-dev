// @vitest-environment jsdom

// Sub task timeline: markers and their labels, the rail, the header bar and settled
// count, the parallel tag, promoted targets on and off the board, the note preview and
// expansion by click or Enter, rows without notes, the empty list and hostile text.

import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { settledSubTasks } from '@/app/components/Card';
import { SubTaskTimeline, notePreview, readNote } from '@/app/components/SubTaskTimeline';
import { isSettledSubTask, promotedTarget, subTaskTone } from '@/app/components/ui';
import type { BoardTicket, SubTask } from '@/lib/tickets/types';
import { makeTicket } from './fixtures';

afterEach(cleanup);

const ON_BOARD = makeTicket({ key: 'TASK-0051', name: 'Write the tests', status: 'In progress' });

const SUBS: SubTask[] = [
  {
    id: 'ST-01',
    subTask: 'Write the CHANGELOG entry',
    status: 'done',
    notes: 'parallel:   CHANGELOG.md, above the last `## 2.0.0` entry',
  },
  {
    id: 'ST-02',
    subTask: 'Build the screen',
    status: 'in progress',
    notes: 'Runs **pnpm build** then `kodi upgrade`',
  },
  { id: 'ST-03', subTask: 'Write the tests', status: 'promoted to TASK-0051' },
  { id: 'ST-04', subTask: 'Search the repository', status: 'todo', notes: 'line one\nline two' },
  { id: 'ST-05', subTask: 'Walk it by hand', status: 'blocked' },
  { id: 'ST-06', subTask: 'Move the old copy', status: 'promoted to TASK-0099' },
];

/** The timeline with its open rows held in state, as the board holds them. */
function Timeline({
  subTasks,
  resolveTicket,
  onOpenTicket,
}: {
  subTasks: SubTask[];
  resolveTicket: (key: string) => BoardTicket | undefined;
  onOpenTicket: (key: string) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((rows) => {
      const next = new Set(rows);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  return (
    <SubTaskTimeline
      subTasks={subTasks}
      isOpen={(id) => open.has(id)}
      onToggle={toggle}
      resolveTicket={resolveTicket}
      onOpenTicket={onOpenTicket}
    />
  );
}

function renderTimeline(
  subTasks: SubTask[] = SUBS,
  opts: { onOpenTicket?: (key: string) => void; board?: BoardTicket[] } = {},
) {
  const board = opts.board ?? [ON_BOARD];
  const onOpenTicket = opts.onOpenTicket ?? vi.fn();
  const resolveTicket = (key: string) => board.find((t) => t.key === key);
  const utils = render(
    <Timeline subTasks={subTasks} resolveTicket={resolveTicket} onOpenTicket={onOpenTicket} />,
  );
  return { ...utils, onOpenTicket, resolveTicket };
}

function row(id: string): HTMLElement {
  const el = document.querySelector(`[data-sub-task="${id}"]`);
  if (!(el instanceof HTMLElement)) throw new Error(`no row ${id}`);
  return el;
}

describe('status rules', () => {
  it('maps each status to its tone, any other word to todo', () => {
    expect(subTaskTone('done')).toBe('done');
    expect(subTaskTone('in progress')).toBe('progress');
    expect(subTaskTone('promoted to TASK-0002')).toBe('promoted');
    expect(subTaskTone('promoted to')).toBe('promoted');
    expect(subTaskTone('todo')).toBe('todo');
    expect(subTaskTone('blocked')).toBe('todo');
    expect(subTaskTone('')).toBe('todo');
  });

  it('counts done and promoted as settled, as the card does', () => {
    const ticket = makeTicket({ subTasks: SUBS });
    expect(SUBS.filter((s) => isSettledSubTask(s.status))).toHaveLength(settledSubTasks(ticket));
    expect(isSettledSubTask('promoted to')).toBe(true);
    expect(isSettledSubTask('in progress')).toBe(false);
  });

  it('reads the promoted target, empty when nothing follows', () => {
    expect(promotedTarget('promoted to TASK-0051')).toBe('TASK-0051');
    expect(promotedTarget('promoted to')).toBe('');
    expect(promotedTarget('done')).toBe('');
  });

  it('strips the parallel prefix and its spaces, and treats whitespace as no note', () => {
    expect(readNote('parallel:   a file')).toEqual({ parallel: true, text: 'a file' });
    expect(readNote('a file, parallel: no')).toEqual({
      parallel: false,
      text: 'a file, parallel: no',
    });
    expect(readNote('   \n ')).toEqual({ parallel: false, text: '' });
    expect(readNote(undefined)).toEqual({ parallel: false, text: '' });
  });

  it('previews the note on one line without backticks', () => {
    expect(notePreview('run `pnpm build`\n  then\tgo')).toBe('run pnpm build then go');
    expect(notePreview('**Careful** run X')).toBe('Careful run X');
  });
});

describe('SubTaskTimeline', () => {
  it('draws nothing for an empty list', () => {
    const { container } = renderTimeline([]);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('heading', { name: 'Sub tasks' })).toBeNull();
  });

  it('draws one row per sub task, in table order, under a Sub tasks heading', () => {
    renderTimeline();
    const section = screen.getByRole('region', { name: 'Sub tasks' });
    const items = within(section).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-sub-task'))).toEqual(SUBS.map((s) => s.id));
  });

  it('labels each marker with its state, keeping an unknown word', () => {
    renderTimeline();
    expect(within(row('ST-01')).getByRole('img', { name: 'done' })).toHaveAttribute(
      'data-tone',
      'done',
    );
    expect(within(row('ST-02')).getByRole('img', { name: 'in progress' })).toHaveAttribute(
      'data-tone',
      'progress',
    );
    expect(within(row('ST-03')).getByRole('img', { name: 'promoted' })).toHaveAttribute(
      'data-tone',
      'promoted',
    );
    expect(within(row('ST-04')).getByRole('img', { name: 'todo' })).toHaveAttribute(
      'data-tone',
      'todo',
    );
    // Any other word is labelled as the state it is drawn as; the word stays in the tooltip.
    const odd = within(row('ST-05')).getByRole('img', { name: 'todo' });
    expect(odd).toHaveAttribute('data-tone', 'todo');
    expect(odd).toHaveAttribute('title', 'blocked');
  });

  it('greens the rail below settled rows, and draws none below the last', () => {
    renderTimeline();
    const rail = (id: string) => row(id).querySelector('[data-rail]');
    expect(rail('ST-01')).toHaveAttribute('data-rail', 'settled');
    expect(rail('ST-01')).toHaveClass('bg-success');
    expect(rail('ST-02')).toHaveAttribute('data-rail', 'open');
    expect(rail('ST-03')).toHaveAttribute('data-rail', 'settled');
    expect(rail('ST-04')).toHaveAttribute('data-rail', 'open');
    expect(rail('ST-05')).toHaveAttribute('data-rail', 'open');
    expect(rail('ST-06')).toBeNull();
  });

  it('shows one hidden segment per sub task coloured as its marker, and the settled count', () => {
    const { container } = renderTimeline();
    const bar = container.querySelector('[data-segments]');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    const segments = Array.from(bar?.children ?? []);
    expect(segments.map((s) => s.getAttribute('data-tone'))).toEqual([
      'done',
      'progress',
      'promoted',
      'todo',
      'todo',
      'promoted',
    ]);
    expect(segments[0]).toHaveClass('bg-success');
    expect(segments[1]).toHaveClass('bg-info');
    expect(segments[2]).toHaveClass('bg-primary');
    expect(segments[3]).toHaveClass('bg-base-300');
    expect(screen.getByText('3 of 6 settled')).toBeInTheDocument();
  });

  it('counts a bare "promoted to" as settled with a promoted marker and no target', () => {
    renderTimeline([{ id: 'ST-01', subTask: 'Moved', status: 'promoted to' }]);
    expect(screen.getByText('1 of 1 settled')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'promoted' })).toBeInTheDocument();
    expect(screen.queryByText(/promoted to/)).toBeNull();
  });

  it('tags a parallel note and removes the prefix from preview and full note', async () => {
    const user = userEvent.setup();
    renderTimeline();
    const r = row('ST-01');
    expect(within(r).getByText('parallel')).toBeInTheDocument();
    expect(within(row('ST-02')).queryByText('parallel')).toBeNull();
    const preview = r.querySelector('[data-preview]');
    expect(preview).toHaveTextContent(/^CHANGELOG\.md, above the last ## 2\.0\.0 entry$/);
    await user.click(within(r).getByRole('button'));
    const note = r.querySelector('[data-note]');
    expect(note?.textContent).toBe('CHANGELOG.md, above the last ## 2.0.0 entry');
    expect(note?.textContent).not.toMatch(/parallel/);
  });

  it('tints the in progress row and says so in words', () => {
    renderTimeline();
    expect(row('ST-02').querySelector('[data-row]')).toHaveClass('bg-info/10');
    expect(within(row('ST-02')).getByText('in progress')).toBeInTheDocument();
    expect(row('ST-04').querySelector('[data-row]')).not.toHaveClass('bg-info/10');
  });

  it('mutes the title of a settled row only', () => {
    renderTimeline();
    expect(within(row('ST-01')).getByText('Write the CHANGELOG entry')).toHaveClass('opacity-60');
    expect(within(row('ST-03')).getByText('Write the tests')).toHaveClass('opacity-60');
    expect(within(row('ST-02')).getByText('Build the screen')).not.toHaveClass('opacity-60');
  });

  it('opens a promoted target on the board through a chip with its status dot', async () => {
    const user = userEvent.setup();
    const { onOpenTicket } = renderTimeline();
    // The status is in words in the chip's name and tooltip, not only in the dot's colour.
    const chip = within(row('ST-03')).getByRole('button', {
      name: 'promoted to TASK-0051 In progress',
    });
    expect(chip).toHaveAttribute('title', 'Open TASK-0051 · In progress');
    expect(chip.querySelector('.kd-status')).toHaveAttribute('data-status', 'In progress');
    expect(chip.querySelector('.kd-status')).toHaveAttribute('aria-hidden', 'true');
    await user.click(chip);
    expect(onOpenTicket).toHaveBeenCalledWith('TASK-0051');
  });

  it('draws a promoted target off the board as plain text', () => {
    renderTimeline();
    const r = row('ST-06');
    expect(within(r).queryByRole('button')).toBeNull();
    expect(r).toHaveTextContent('promoted to TASK-0099');
  });

  it('previews a note on one line and opens it by click, turning the chevron', async () => {
    const user = userEvent.setup();
    renderTimeline();
    const r = row('ST-02');
    const control = within(r).getByRole('button');
    expect(control).toHaveAttribute('aria-expanded', 'false');
    // Bold is drawn in the open note, so the preview shows its words without the asterisks.
    expect(r.querySelector('[data-preview]')).toHaveTextContent(
      /^Runs pnpm build then kodi upgrade$/,
    );
    expect(r.querySelector('[data-preview]')).toHaveClass('truncate');
    expect(r.querySelector('[data-chevron]')).toHaveAttribute('data-chevron', 'closed');

    await user.click(control);
    expect(control).toHaveAttribute('aria-expanded', 'true');
    expect(r.querySelector('[data-chevron]')).toHaveAttribute('data-chevron', 'open');
    expect(r.querySelector('[data-preview]')).toBeNull();
    const note = r.querySelector('[data-note]') as HTMLElement;
    expect(within(note).getByText('pnpm build').tagName).toBe('STRONG');
    expect(within(note).getByText('kodi upgrade').tagName).toBe('CODE');

    await user.click(control);
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(r.querySelector('[data-note]')).toBeNull();
  });

  it('opens and closes a note with Enter', async () => {
    const user = userEvent.setup();
    renderTimeline();
    const control = within(row('ST-04')).getByRole('button');
    control.focus();
    await user.keyboard('{Enter}');
    expect(control).toHaveAttribute('aria-expanded', 'true');
    expect(row('ST-04').querySelector('[data-note]')?.textContent).toBe('line one\nline two');
    await user.keyboard('{Enter}');
    expect(control).toHaveAttribute('aria-expanded', 'false');
  });

  it('leaves a row without notes, or with whitespace only, out of the controls', () => {
    renderTimeline([
      { id: 'ST-01', subTask: 'No note', status: 'todo' },
      { id: 'ST-02', subTask: 'Blank note', status: 'todo', notes: '  \n ' },
    ]);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(document.querySelector('[data-chevron]')).toBeNull();
    expect(document.querySelector('[data-preview]')).toBeNull();
  });

  it('keeps an open row open when a live update brings new sub tasks', async () => {
    const user = userEvent.setup();
    const { rerender, resolveTicket, onOpenTicket } = renderTimeline();
    await user.click(within(row('ST-04')).getByRole('button'));
    const updated = [...SUBS.slice(0, 3), { ...SUBS[3], status: 'done' }, ...SUBS.slice(4)];
    rerender(
      <Timeline subTasks={updated} resolveTicket={resolveTicket} onOpenTicket={onOpenTicket} />,
    );
    expect(within(row('ST-04')).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('4 of 6 settled')).toBeInTheDocument();
  });

  it('draws hostile titles and notes as literal text', async () => {
    const user = userEvent.setup();
    const hostile = '<img src=x onerror="alert(1)"><script>alert(2)</script>';
    renderTimeline([{ id: 'ST-01', subTask: hostile, status: hostile, notes: hostile }]);
    expect(within(screen.getByRole('button')).getByText(hostile)).toBeInTheDocument();
    expect(document.querySelector('[data-preview]')?.textContent).toBe(hostile);
    expect(screen.getByRole('img', { name: 'todo' })).toHaveAttribute('title', hostile);
    await user.click(screen.getByRole('button'));
    expect(document.querySelector('[data-note]')?.textContent).toBe(hostile);
    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});
