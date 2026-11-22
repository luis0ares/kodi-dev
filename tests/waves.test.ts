import { describe, expect, it } from 'vitest';
import type { TicketRef } from '../src/providers/types.js';
import type { TicketStatus } from '../src/templates/ticket.js';
import { renderProcedure, TRACK_PROCEDURES } from '../src/track.js';
import { planWaves, resolveRange, touchOverlaps } from '../src/waves.js';

function ref(
  key: string,
  dependencies: string[] = [],
  touch: string[] = [`src/${key}.ts`],
  status: TicketStatus = 'Pending',
): TicketRef {
  return { key, title: key, status, slug: key, dependencies, track: 'standard', touch };
}

describe('range', () => {
  it('takes ids between the ends, plus anything on a dependency path between them', () => {
    const refs = [
      ref('10'),
      ref('11', ['10']),
      ref('5', ['11']), // on the path, outside the id span
      ref('12', ['5']),
      ref('13'), // outside both
    ];
    expect(resolveRange(refs, '10', '12').map((t) => t.key)).toEqual(['5', '10', '11', '12']);
  });

  it('drops Done tickets', () => {
    const refs = [ref('1', [], undefined, 'Done'), ref('2', ['1'])];
    expect(resolveRange(refs, '1', '2').map((t) => t.key)).toEqual(['2']);
  });
});

describe('waves', () => {
  it('builds two independent tickets together and their dependent after both', () => {
    const refs = [ref('1'), ref('2'), ref('3', ['1', '2'])];
    const plan = planWaves(refs, { from: '1', to: '3', parallel: 2 });
    expect(plan.waves).toEqual([['1', '2'], ['3']]);
    expect(plan.blocked).toEqual([]);
  });

  it('caps a wave at --parallel, taking ties by id', () => {
    const refs = [ref('3'), ref('1'), ref('2')];
    expect(planWaves(refs, { from: '1', to: '3', parallel: 2 }).waves).toEqual([['1', '2'], ['3']]);
  });

  it('pushes a ticket whose touch set overlaps to the next wave, never drops it', () => {
    const refs = [
      ref('1', [], ['backend/app/users/']),
      ref('2', [], ['backend/app/users/routes.py']),
      ref('3', [], ['frontend/src/a.tsx']),
    ];
    const plan = planWaves(refs, { from: '1', to: '3', parallel: 3 });
    expect(plan.waves).toEqual([['1', '3'], ['2']]);
  });

  it('runs a ticket with an unknown touch set alone, like the closing full-gate ticket', () => {
    const refs = [ref('1'), ref('2'), ref('3', ['1', '2'], []), ref('4')];
    const plan = planWaves(refs, { from: '1', to: '4', parallel: 4 });
    expect(plan.waves).toEqual([['1', '2', '4'], ['3']]);
  });

  it('leaves out what the run already finished, and re-plans the rest', () => {
    const refs = [ref('1'), ref('2'), ref('3', ['1', '2'])];
    const plan = planWaves(refs, { from: '1', to: '3', parallel: 2, done: ['1'] });
    expect(plan.waves).toEqual([['2'], ['3']]);
  });

  it('blocks a ticket on an open dependency outside the range, and what stands on it', () => {
    const refs = [ref('1', ['9']), ref('2', ['1']), ref('3'), ref('9')];
    const plan = planWaves(refs, { from: '1', to: '3', parallel: 2 });
    expect(plan.waves).toEqual([['3']]);
    expect(plan.blocked).toEqual([
      { key: '1', by: ['9'] },
      { key: '2', by: ['1'] },
    ]);
  });

  it('treats a dependency that is not listed as Done', () => {
    const refs = [ref('2', ['1'])];
    expect(planWaves(refs, { from: '1', to: '2', parallel: 2 }).waves).toEqual([['2']]);
  });
});

describe('touch overlap', () => {
  it.each([
    [['a/b.ts'], ['a/b.ts'], true],
    [['a/'], ['a/b/c.ts'], true],
    [['src/**/*.ts'], ['src/x/y.ts'], true],
    [['a/b.ts (new)'], ['a/b.ts'], true],
    [['a/b.ts'], ['a/bc.ts'], false],
    [['backend/'], ['frontend/'], false],
  ])('%j vs %j → %s', (a, b, hit) => {
    expect(touchOverlaps(a, b)).toBe(hit);
  });
});

describe('track procedures', () => {
  it('trivial runs no reviewer, no designer, no checkpoint', () => {
    expect(TRACK_PROCEDURES.trivial).toEqual({
      reviewer: false,
      designer: false,
      checkpoint: false,
    });
  });

  it('standard adds the reviewer, and the designer when UI changes', () => {
    expect(TRACK_PROCEDURES.standard).toEqual({
      reviewer: true,
      designer: 'when-ui',
      checkpoint: false,
    });
  });

  it('risky adds a human checkpoint before the PR', () => {
    expect(TRACK_PROCEDURES.risky.checkpoint).toBe(true);
    expect(renderProcedure('1778', 'risky')).toContain('checkpoint:  yes');
  });

  it('keeps the scoped gate on every track', () => {
    for (const t of ['trivial', 'standard', 'risky'] as const)
      expect(renderProcedure('1', t)).toContain('gate:        scoped to the diff, every track');
  });
});
