// Unit tests for the shared presentational helpers (`app/components/ui.ts`):
// the prUrl scheme allow-list (`safeHttpUrl`), the empty/blank
// absence gate (`hasText`, ), the blocking dependencies and the card's dependency
// badge state. These are pure functions with no DOM, so
// this file stays in the default `node` environment (no jsdom docblock).

import { describe, expect, it } from 'vitest';
import {
  blockingDependencies,
  dependencyBadge,
  hasText,
  safeHttpUrl,
} from '@/app/components/ui';
import type { BoardTicket, TicketStatus } from '@/lib/tickets/types';

describe('safeHttpUrl — prUrl scheme allow-list', () => {
  it('accepts http: and https: URLs', () => {
    expect(safeHttpUrl('http://example.com')).toBe('http://example.com/');
    expect(safeHttpUrl('https://github.com/org/repo/pull/7')).toBe(
      'https://github.com/org/repo/pull/7',
    );
  });

  it('trims surrounding whitespace before validating', () => {
    expect(safeHttpUrl('  https://example.com/pr  ')).toBe('https://example.com/pr');
  });

  it('rejects the javascript: scheme (XSS vector)', () => {
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
  });

  it('rejects the data: scheme', () => {
    expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });

  it('rejects the vbscript: scheme', () => {
    expect(safeHttpUrl('vbscript:msgbox(1)')).toBeNull();
  });

  it('rejects the file: scheme', () => {
    expect(safeHttpUrl('file:///etc/passwd')).toBeNull();
  });

  it('rejects protocol-relative //host URLs', () => {
    expect(safeHttpUrl('//evil.example.com/pr')).toBeNull();
  });

  it('rejects garbage / non-URL text', () => {
    expect(safeHttpUrl('not a url')).toBeNull();
    expect(safeHttpUrl('ftp://example.com')).toBeNull();
  });

  it('treats empty / whitespace / null / undefined as absent', () => {
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl('   ')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});

describe('hasText — empty/blank optional strings are absent', () => {
  it('is true for a string with visible content', () => {
    expect(hasText('x')).toBe(true);
    expect(hasText('  padded  ')).toBe(true);
  });

  it('is false for empty, whitespace-only, null, and undefined', () => {
    expect(hasText('')).toBe(false);
    expect(hasText('   ')).toBe(false);
    expect(hasText('\n\t ')).toBe(false);
    expect(hasText(null)).toBe(false);
    expect(hasText(undefined)).toBe(false);
  });
});


describe('dependencyBadge — what a card says about the tickets it waits for', () => {
  const board = new Map<string, Pick<BoardTicket, 'key' | 'status'>>(
    (
      [
        ['TASK-0001', 'Done'],
        ['TASK-0002', 'Done'],
        ['TASK-0003', 'In progress'],
        ['TASK-0004', 'Pending'],
      ] as Array<[string, TicketStatus]>
    ).map(([key, status]) => [key, { key, status }]),
  );
  const find = (key: string) => board.get(key) as BoardTicket | undefined;
  const keys = (deps: BoardTicket[]) => deps.map((d) => d.key);

  it('blocks on dependencies on the board that are not Done, each once, in order', () => {
    expect(
      keys(blockingDependencies(['TASK-0004', 'TASK-0001', 'TASK-0999', 'TASK-0003', 'TASK-0004'], find)),
    ).toEqual(['TASK-0004', 'TASK-0003']);
  });

  it('is blocked while any dependency on the board is not Done', () => {
    const badge = dependencyBadge(['TASK-0001', 'TASK-0003', 'TASK-0999'], find);
    expect(badge?.kind).toBe('blocked');
    expect(badge?.kind === 'blocked' && keys(badge.blockers)).toEqual(['TASK-0003']);
  });

  it('is cleared when every dependency is on the board and Done', () => {
    expect(dependencyBadge(['TASK-0001', 'TASK-0002', 'TASK-0001'], find)).toEqual({
      kind: 'cleared',
      keys: ['TASK-0001', 'TASK-0002'],
    });
  });

  it('is off-board, never blocked, when a dependency is not on the board', () => {
    expect(dependencyBadge(['TASK-0999'], find)).toEqual({ kind: 'off-board', keys: ['TASK-0999'] });
    expect(dependencyBadge(['TASK-0001', 'TASK-0999'], find)).toEqual({
      kind: 'off-board',
      keys: ['TASK-0001', 'TASK-0999'],
    });
  });

  it('is nothing for a ticket with no dependencies', () => {
    expect(dependencyBadge([], find)).toBeNull();
  });
});
