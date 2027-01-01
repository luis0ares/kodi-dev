// @vitest-environment jsdom

// Sub task timeline: markers and their labels, the rail, the header bar and settled
// count, the order of the rows, the dependencies they name and the parallel tag, promoted
// targets on and off the board, the note preview and expansion by click or Enter, rows
// without notes, the empty list and hostile text.

import '@testing-library/jest-dom/vitest';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { settledSubTasks } from '@/app/components/Card';
import { SubTaskTimeline, notePreview } from '@/app/components/SubTaskTimeline';
import {
  isSettledSubTask,
  orderSubTasks,
  parallelSubTasks,
  promotedTarget,
  subTaskTone,
} from '@/app/components/ui';
import type { BoardTicket, SubTask } from '@/lib/tickets/types';
import { makeTicket } from './fixtures';

afterEach(cleanup);

const ON_BOARD = makeTicket({ key: 'TASK-0051', name: 'Write the tests', status: 'In progress' });

// Each one waits for the row before it, as an old table reads.
const SUBS: SubTask[] = [
  {
    id: 'ST-01',
    subTask: 'Write the CHANGELOG entry',
    dependsOn: [],
    status: 'done',
    notes: 'parallel:   CHANGELOG.md, above the last `## 2.0.0` entry',
  },
  {
    id: 'ST-02',
    subTask: 'Build the screen',
    dependsOn: ['ST-01'],
    status: 'in progress',
    notes: 'Runs **pnpm build** then `kodi upgrade`',
  },
  { id: 'ST-03', subTask: 'Write the tests', dependsOn: ['ST-02'], status: 'promoted to TASK-0051' },
  {
    id: 'ST-04',
    subTask: 'Search the repository',
    dependsOn: ['ST-03'],
    status: 'todo',
    notes: 'line one\nline two',
  },
  { id: 'ST-05', subTask: 'Walk it by hand', dependsOn: ['ST-04'], status: 'blocked' },
  { id: 'ST-06', subTask: 'Move the old copy', dependsOn: ['ST-05'], status: 'promoted to TASK-0099' },
];

/** A todo sub task with no note, waiting for the given ones. */
const sub = (id: string, ...dependsOn: string[]): SubTask => ({
  id,
  subTask: `Build ${id}`,
  dependsOn,
  status: 'todo',
});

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

  it('previews the note on one line without backticks', () => {
    expect(notePreview('run `pnpm build`\n  then\tgo')).toBe('run pnpm build then go');
    expect(notePreview('**Careful** run X')).toBe('Careful run X');
  });
});

describe('order and parallel rules', () => {
  const order = (subs: SubTask[]) => orderSubTasks(subs).map((s) => s.id);
  const parallel = (subs: SubTask[]) => [...parallelSubTasks(subs)].map((s) => s.id);

  it('takes the first row in table order whose dependencies are all drawn', () => {
    expect(order([sub('A'), sub('B'), sub('C')])).toEqual(['A', 'B', 'C']);
    expect(order([sub('A', 'D'), sub('B'), sub('C', 'B'), sub('D')])).toEqual(['B', 'C', 'D', 'A']);
    // B is free as soon as C is drawn, so it comes before D.
    expect(order([sub('A'), sub('B', 'C'), sub('C'), sub('D')])).toEqual(['A', 'C', 'B', 'D']);
    expect(order([])).toEqual([]);
  });

  it('leaves the given list as it was', () => {
    const subs = [sub('A', 'B'), sub('B')];
    orderSubTasks(subs);
    expect(subs.map((s) => s.id)).toEqual(['A', 'B']);
  });

  it('puts a cycle and what waits for it last, in table order', () => {
    const subs = [sub('A', 'B'), sub('B', 'C'), sub('C', 'B'), sub('D'), sub('E', 'D')];
    expect(order(subs)).toEqual(['D', 'E', 'A', 'B', 'C']);
    expect(order([sub('A', 'A'), sub('B')])).toEqual(['B', 'A']);
    expect(parallel(subs)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(parallel([sub('A', 'B'), sub('B', 'A')])).toEqual([]);
  });

  it('marks the rows with no path to or from another one, directly or through others', () => {
    // A → B → D and A → C → D: only B and C can be built side by side.
    const diamond = [sub('A'), sub('B', 'A'), sub('C', 'A'), sub('D', 'B', 'C')];
    expect(parallel(diamond)).toEqual(['B', 'C']);
    expect(parallel([sub('A'), sub('B', 'A'), sub('C', 'B')])).toEqual([]);
    expect(parallel([sub('A'), sub('B')])).toEqual(['A', 'B']);
    expect(parallel([sub('A')])).toEqual([]);
  });

  it('ignores the status when it marks a row', () => {
    const subs = [{ ...sub('A'), status: 'done' }, { ...sub('B'), status: 'in progress' }];
    expect(parallel(subs)).toEqual(['A', 'B']);
  });

  it('ignores an ID the table does not have', () => {
    expect(order([sub('A', 'Z'), sub('B', 'A')])).toEqual(['A', 'B']);
    expect(parallel([sub('A', 'Z'), sub('B', 'A')])).toEqual([]);
    expect(parallel([sub('A', 'Z'), sub('B', 'Z')])).toEqual(['A', 'B']);
  });
});

describe('SubTaskTimeline', () => {
  it('draws nothing for an empty list', () => {
    const { container } = renderTimeline([]);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('heading', { name: 'Sub tasks' })).toBeNull();
  });

  it('draws one row per sub task under a Sub tasks heading, an old table in its order', () => {
    renderTimeline();
    const section = screen.getByRole('region', { name: 'Sub tasks' });
    const items = within(section).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-sub-task'))).toEqual(SUBS.map((s) => s.id));
    expect(within(section).queryByText('parallel')).toBeNull();
    expect(row('ST-04').querySelector('[data-after]')).toHaveTextContent(/^after ST-03$/);
  });

  it('draws each row after the ones it waits for, with rail and segments in that order', () => {
    const { container } = renderTimeline([
      sub('ST-01', 'ST-03'),
      { ...sub('ST-02'), status: 'done' },
      { ...sub('ST-03', 'ST-02'), status: 'in progress' },
    ]);
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-sub-task'))).toEqual([
      'ST-02',
      'ST-03',
      'ST-01',
    ]);
    const tones = Array.from(container.querySelector('[data-segments]')!.children).map((s) =>
      s.getAttribute('data-tone'),
    );
    expect(tones).toEqual(['done', 'progress', 'todo']);
    expect(row('ST-02').querySelector('[data-rail]')).toHaveAttribute('data-rail', 'settled');
    expect(row('ST-03').querySelector('[data-rail]')).toHaveAttribute('data-rail', 'open');
    expect(row('ST-01').querySelector('[data-rail]')).toBeNull();
  });

  it('names the direct dependencies in the order of the table cell, as plain text', () => {
    renderTimeline([
      sub('ST-01'),
      sub('ST-02', 'ST-01'),
      sub('ST-03', 'ST-02', 'ST-01', 'ST-02'),
      sub('ST-04', 'ST-03', 'ST-99'),
    ]);
    const after = (id: string) => row(id).querySelector('[data-after]');
    expect(after('ST-01')).toBeNull();
    expect(after('ST-03')).toHaveTextContent(/^after ST-02, ST-01$/);
    // An ID the table does not have is named all the same.
    expect(after('ST-04')).toHaveTextContent(/^after ST-03, ST-99$/);
    expect(after('ST-04')?.querySelector('.font-mono')).toHaveTextContent('ST-03, ST-99');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('tags only the rows that can be built beside another one', () => {
    renderTimeline([
      sub('ST-01'),
      sub('ST-02', 'ST-01'),
      sub('ST-03', 'ST-01'),
      sub('ST-04', 'ST-02', 'ST-03'),
    ]);
    const tagged = screen.getAllByRole('listitem').filter((li) => within(li).queryByText('parallel'));
    expect(tagged.map((li) => li.getAttribute('data-sub-task'))).toEqual(['ST-02', 'ST-03']);
    expect(within(tagged[0]).getByText('parallel')).toHaveClass('border-dashed');
  });

  it('draws a cycle last, in table order, without failing', () => {
    renderTimeline([sub('ST-01', 'ST-02'), sub('ST-02', 'ST-01'), sub('ST-03')]);
    expect(
      screen.getAllByRole('listitem').map((li) => li.getAttribute('data-sub-task')),
    ).toEqual(['ST-03', 'ST-01', 'ST-02']);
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
    // Any other word is labelled with the state it is drawn as and the word itself.
    const odd = within(row('ST-05')).getByRole('img', { name: 'todo (blocked)' });
    expect(odd).toHaveAttribute('data-tone', 'todo');
    expect(odd).toHaveAttribute('title', 'blocked');
  });

  it('labels a marker with an empty status as todo', () => {
    renderTimeline([{ ...sub('ST-01'), status: '' }, { ...sub('ST-02'), status: '  ' }]);
    expect(screen.getAllByRole('img', { name: 'todo' })).toHaveLength(2);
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
    renderTimeline([{ id: 'ST-01', subTask: 'Moved', dependsOn: [], status: 'promoted to' }]);
    expect(screen.getByText('1 of 1 settled')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'promoted' })).toBeInTheDocument();
    expect(screen.queryByText(/promoted to/)).toBeNull();
  });

  it('shows a parallel prefix as it is written, in preview and full note, and tags nothing', async () => {
    const user = userEvent.setup();
    renderTimeline();
    const r = row('ST-01');
    expect(within(r).queryByText('parallel')).toBeNull();
    expect(r.querySelector('[data-preview]')).toHaveTextContent(
      /^parallel: CHANGELOG\.md, above the last ## 2\.0\.0 entry$/,
    );
    await user.click(within(r).getByRole('button'));
    expect(r.querySelector('[data-note]')?.textContent).toBe(
      'parallel:   CHANGELOG.md, above the last ## 2.0.0 entry',
    );
    expect(within(r).queryByText('parallel')).toBeNull();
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
      { id: 'ST-01', subTask: 'No note', dependsOn: [], status: 'todo' },
      { id: 'ST-02', subTask: 'Blank note', dependsOn: [], status: 'todo', notes: '  \n ' },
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
    renderTimeline([{ id: 'ST-01', subTask: hostile, dependsOn: [], status: hostile, notes: hostile }]);
    expect(within(screen.getByRole('button')).getByText(hostile)).toBeInTheDocument();
    expect(document.querySelector('[data-preview]')?.textContent).toBe(hostile);
    expect(screen.getByRole('img', { name: `todo (${hostile})` })).toHaveAttribute('title', hostile);
    await user.click(screen.getByRole('button'));
    expect(document.querySelector('[data-note]')?.textContent).toBe(hostile);
    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });
});
