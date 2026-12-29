import { describe, expect, it } from 'vitest';
import {
  buildDependencyForest,
  renderForest,
  TREE_HEADING,
  type TreeNode,
} from '../src/commands/tickets.js';
import type { TicketStatus } from '../src/templates/legacy-ticket.js';
import type { TicketRef } from '../src/providers/types.js';

function ref(
  key: string,
  status: TicketStatus,
  dependencies: string[] = [],
  title = `Ticket ${key}`,
): TicketRef {
  return {
    key,
    title,
    status,
    slug: key.toLowerCase(),
    dependencies,
    track: 'standard',
    touch: [],
  };
}

describe('tickets tree — buildDependencyForest', () => {
  it("roots the finishing tickets and hangs each ticket's dependencies beneath it", () => {
    const forest = buildDependencyForest([
      ref('1206', 'Pending'),
      ref('1207', 'Pending', ['1206']),
      ref('1208', 'Pending', ['1206']),
    ]);
    // nothing depends on 1207 or 1208 → both are roots; 1206 is placed once, under 1207
    expect(forest.map((n) => n.ref.key)).toEqual(['1207', '1208']);
    expect(forest[0].children.map((c) => c.ref.key)).toEqual(['1206']);
    expect(forest[0].children[0].base).toBe(true);
    expect(forest[1].children).toEqual([]);
    expect(forest[1].after).toEqual(['1206']);
    expect(forest.every((n) => n.base === false)).toBe(true);
  });

  it('excludes Done tickets, and a ticket blocked only by a Done ticket becomes a base', () => {
    const forest = buildDependencyForest([
      ref('1', 'Done'),
      ref('2', 'Pending', ['1']), // its only blocker is Done → satisfied → a base
    ]);
    expect(forest.map((n) => n.ref.key)).toEqual(['2']);
    expect(forest[0].base).toBe(true);
  });

  it('shows every ticket once, naming a dependency placed elsewhere in `after`', () => {
    const forest = buildDependencyForest([
      ref('1', 'Pending'),
      ref('2', 'Pending', ['1']),
      ref('3', 'Pending', ['1']),
      ref('4', 'Pending', ['2', '3']), // depends on both 2 and 3
    ]);
    expect(forest.map((n) => n.ref.key)).toEqual(['4']);
    const [under2, under3] = forest[0].children;
    expect([under2.ref.key, under3.ref.key]).toEqual(['2', '3']);
    expect(under2.children.map((c) => c.ref.key)).toEqual(['1']);
    expect(under3.children).toEqual([]);
    expect(under3.after).toEqual(['1']);
  });

  it('walks the longest dependency chain first', () => {
    const forest = buildDependencyForest([
      ref('1', 'Pending'),
      ref('2', 'Pending', ['1']),
      ref('3', 'Pending', ['2']),
      ref('4', 'Pending', ['1', '3']), // 1 is a short-cut; 3 → 2 → 1 is the long way
    ]);
    const chain: string[] = [];
    for (let n: TreeNode | undefined = forest[0]; n; n = n.children[0]) chain.push(n.ref.key);
    expect(chain).toEqual(['4', '3', '2', '1']);
    expect(forest[0].after).toEqual(['1']);
  });

  it('sorts roots numerically (1206 < 1210, not lexically)', () => {
    const forest = buildDependencyForest([
      ref('1210', 'Pending', ['1206']),
      ref('1206', 'Pending'),
      ref('1207', 'Pending', ['1206']),
    ]);
    expect(forest.map((n) => n.ref.key)).toEqual(['1207', '1210']);
  });

  it('surfaces cycle survivors rather than dropping them', () => {
    // 1 ↔ 2 depend on each other → neither is a root, but both must still appear
    const forest = buildDependencyForest([ref('1', 'Pending', ['2']), ref('2', 'Pending', ['1'])]);
    const keys = new Set<string>();
    const collect = (n: TreeNode) => {
      keys.add(n.ref.key);
      n.children.forEach(collect);
    };
    forest.forEach(collect);
    expect(keys).toEqual(new Set(['1', '2']));
    expect(forest.every((n) => n.base === false)).toBe(true); // cycle nodes aren't bases
  });

  it('returns an empty forest when every ticket is Done', () => {
    expect(buildDependencyForest([ref('1', 'Done'), ref('2', 'Done')])).toEqual([]);
  });
});

describe('tickets tree — renderForest', () => {
  it('draws box branches, shows status, and flags the ready base with "start here"', () => {
    const out = renderForest(
      buildDependencyForest([
        ref('1206', 'Pending', [], 'audit_logs table'),
        ref('1207', 'In progress', ['1206'], 'Mutation audit: Patient'),
        ref('1208', 'Pending', ['1207'], 'Mutation audit: clinical'),
        ref('1209', 'Pending', ['1207'], 'Mutation audit: billing'),
        ref('1210', 'Pending', ['1208', '1209'], 'Closing gate'),
      ]),
    );
    expect(out).toBe(
      [
        TREE_HEADING,
        '',
        '└─ 1210  (Pending)  Closing gate',
        '   ├─ 1208  (Pending)  Mutation audit: clinical',
        '   │  └─ 1207  (In progress)  Mutation audit: Patient',
        '   │     └─ 1206  (Pending)  audit_logs table  [BASE] ◄ start here',
        '   └─ 1209  (Pending)  Mutation audit: billing',
      ].join('\n'),
    );
  });

  it('marks an already-started base [BASE] without "start here"', () => {
    const out = renderForest(buildDependencyForest([ref('1', 'In progress', [], 'Base')]));
    expect(out).toBe(`${TREE_HEADING}\n\n└─ 1  (In progress)  Base  [BASE]`);
    expect(out).not.toContain('start here');
  });

  it('reports an empty forest with a friendly message', () => {
    expect(renderForest([])).toBe('No not-done tickets to show.');
  });
});
