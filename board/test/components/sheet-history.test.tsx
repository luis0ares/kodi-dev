// @vitest-environment jsdom

// The tickets page's sheets in the browser history: a ticket sheet kept in ?ticket=
// with a document sheet over it kept in &doc=, each step one entry, the ticket sheet's
// own Back and Forward skipping the entries of the documents opened over it.

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTicketSheetHistory } from '@/app/components/useArtifactHistory';

const param = (name: string) => new URL(window.location.href).searchParams.get(name);
const settle = (check: () => void) => waitFor(check);

beforeEach(() => {
  window.history.replaceState(null, '', '/shop/tickets');
});
afterEach(() => {
  cleanup();
});

describe('useTicketSheetHistory', () => {
  it('keeps the open ticket in ?ticket=, one entry per open, follow and close', () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    expect(result.current.ticket.current).toBeNull();
    expect(result.current.doc.current).toBeNull();
    const before = window.history.length;

    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.ticket.go('TASK-0002'));
    expect(param('ticket')).toBe('TASK-0002');
    expect(result.current.ticket.history).toEqual(['TASK-0001', 'TASK-0002']);
    expect(result.current.ticket.at).toBe(1);
    expect(result.current.ticket.canBack).toBe(true);
    expect(window.history.length).toBe(before + 2);

    act(() => result.current.ticket.go('TASK-0002'));
    expect(window.history.length).toBe(before + 2);

    act(() => result.current.ticket.close());
    expect(result.current.ticket.current).toBeNull();
    expect(param('ticket')).toBeNull();
    expect(window.history.length).toBe(before + 3);
  });

  it('opening from a card starts a new trail holding only that ticket', () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.ticket.go('TASK-0002'));
    act(() => result.current.ticket.close());
    act(() => result.current.ticket.open('TASK-0003'));
    expect(result.current.ticket.history).toEqual(['TASK-0003']);
    expect(result.current.ticket.canBack).toBe(false);
  });

  it('opens a document over the ticket in &doc=, and closing it shows the ticket again', async () => {
    window.history.replaceState({ __NA: true }, '', '/shop/tickets?x=1');
    const { result } = renderHook(() => useTicketSheetHistory());
    const before = window.history.length;
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.doc.open('PRD-0001'));
    act(() => result.current.doc.go('ADR-0001'));
    expect(window.location.search).toBe('?x=1&ticket=TASK-0001&doc=ADR-0001');
    expect(result.current.doc.history).toEqual(['PRD-0001', 'ADR-0001']);
    expect(result.current.ticket.current).toBe('TASK-0001');
    expect(window.history.state).toMatchObject({ __NA: true });

    act(() => result.current.doc.close());
    expect(result.current.doc.current).toBeNull();
    expect(result.current.ticket.current).toBe('TASK-0001');
    expect(window.location.search).toBe('?x=1&ticket=TASK-0001');
    expect(window.history.length).toBe(before + 4);

    // The browser's own Back walks entry by entry, document ones included.
    window.history.back();
    await settle(() => expect(result.current.doc.current).toBe('ADR-0001'));
    expect(result.current.ticket.current).toBe('TASK-0001');
    window.history.back();
    await settle(() => expect(result.current.doc.current).toBe('PRD-0001'));
    window.history.back();
    await settle(() => expect(result.current.doc.current).toBeNull());
    expect(result.current.ticket.current).toBe('TASK-0001');
    expect(param('doc')).toBeNull();
  });

  it('closing the ticket sheet closes the document over it in the same entry', async () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.doc.open('PRD-0001'));
    const before = window.history.length;
    act(() => result.current.ticket.close());
    expect(window.history.length).toBe(before + 1);
    expect(result.current.ticket.current).toBeNull();
    expect(result.current.doc.current).toBeNull();
    expect(param('ticket')).toBeNull();
    expect(param('doc')).toBeNull();

    window.history.back();
    await settle(() => expect(result.current.doc.current).toBe('PRD-0001'));
    expect(result.current.ticket.current).toBe('TASK-0001');
  });

  it('opens no document while no ticket is open', () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    const before = window.history.length;
    act(() => result.current.doc.open('PRD-0001'));
    expect(result.current.doc.current).toBeNull();
    expect(param('doc')).toBeNull();
    expect(window.history.length).toBe(before);
  });

  it("the sheet's Back and Forward move between tickets, skipping document entries", async () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.doc.open('PRD-0001'));
    act(() => result.current.doc.go('ADR-0001'));
    act(() => result.current.doc.close());
    act(() => result.current.ticket.go('TASK-0002'));
    act(() => result.current.doc.open('HLD-0001'));
    act(() => result.current.doc.close());
    act(() => result.current.ticket.go('TASK-0003'));
    expect(result.current.ticket.history).toEqual(['TASK-0001', 'TASK-0002', 'TASK-0003']);
    const length = window.history.length;

    act(() => result.current.ticket.back());
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0002'));
    expect(result.current.doc.current).toBeNull();
    expect(param('doc')).toBeNull();

    act(() => result.current.ticket.back());
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0001'));
    expect(result.current.doc.current).toBeNull();
    expect(result.current.ticket.canBack).toBe(false);
    expect(result.current.ticket.history).toEqual(['TASK-0001', 'TASK-0002', 'TASK-0003']);

    act(() => result.current.ticket.forward());
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0002'));
    expect(result.current.doc.current).toBeNull();

    act(() => result.current.ticket.jump(2));
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0003'));
    act(() => result.current.ticket.jump(0));
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0001'));
    expect(result.current.doc.current).toBeNull();

    // The sheet's buttons add no entry.
    expect(window.history.length).toBe(length);
  });

  it('a link after going back drops the tickets ahead', async () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.ticket.go('TASK-0002'));
    act(() => result.current.ticket.back());
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0001'));
    expect(result.current.ticket.canForward).toBe(true);
    act(() => result.current.ticket.go('TASK-0003'));
    expect(result.current.ticket.history).toEqual(['TASK-0001', 'TASK-0003']);
    expect(result.current.ticket.canForward).toBe(false);
  });

  it('a page load reopens the ticket and the document over it, without a new entry', async () => {
    window.history.replaceState(null, '', '/shop/tickets?ticket=TASK-0002&doc=PRD-0001&x=1');
    const before = window.history.length;
    const { result } = renderHook(() => useTicketSheetHistory('TASK-0002', 'PRD-0001'));
    expect(result.current.ticket.current).toBe('TASK-0002');
    expect(result.current.doc.current).toBe('PRD-0001');
    expect(window.history.length).toBe(before);
    expect(window.location.search).toBe('?ticket=TASK-0002&doc=PRD-0001&x=1');

    // Leaving and coming back reopens what the page loaded on.
    act(() => result.current.doc.close());
    window.history.back();
    await settle(() => expect(result.current.doc.current).toBe('PRD-0001'));
    expect(result.current.ticket.current).toBe('TASK-0002');
  });

  it('a document in the URL without a ticket is removed with a replace', () => {
    window.history.replaceState(null, '', '/shop/tickets?doc=PRD-0001&x=1');
    const before = window.history.length;
    const { result } = renderHook(() => useTicketSheetHistory(null, 'PRD-0001'));
    expect(result.current.ticket.current).toBeNull();
    expect(result.current.doc.current).toBeNull();
    expect(param('doc')).toBeNull();
    expect(window.location.search).toBe('?x=1');
    expect(window.history.length).toBe(before);
  });

  it('a value that is not a ticket key opens nothing, and drops the document beside it', () => {
    window.history.replaceState(null, '', '/shop/tickets?ticket=../etc&doc=PRD-0001');
    const { result } = renderHook(() => useTicketSheetHistory('../etc', 'PRD-0001'));
    expect(result.current.ticket.current).toBeNull();
    expect(result.current.doc.current).toBeNull();
    expect(param('doc')).toBeNull();
  });

  it('a document value that is not an ID is ignored and the ticket still opens', () => {
    window.history.replaceState(null, '', '/shop/tickets?ticket=TASK-0001&doc=nope');
    const { result } = renderHook(() => useTicketSheetHistory('TASK-0001', 'nope'));
    expect(result.current.ticket.current).toBe('TASK-0001');
    expect(result.current.doc.current).toBeNull();
  });

  it('dropping an unknown ticket replaces the entry: no new entry, Back never leads to it', async () => {
    window.history.replaceState({ __NA: true }, '', '/shop/tickets?x=1');
    window.history.pushState({ __NA: true }, '', '/shop/tickets?ticket=TASK-0009&doc=PRD-0001&x=1');
    const before = window.history.length;
    const { result } = renderHook(() => useTicketSheetHistory('TASK-0009', 'PRD-0001'));
    expect(result.current.ticket.current).toBe('TASK-0009');

    act(() => result.current.drop());
    expect(result.current.ticket.current).toBeNull();
    expect(result.current.doc.current).toBeNull();
    expect(window.location.search).toBe('?x=1');
    expect(window.history.length).toBe(before);
    expect(window.history.state).toMatchObject({ __NA: true });

    // The dropped entry no longer holds the ticket: going away and back keeps it closed.
    window.history.back();
    await settle(() => expect(window.location.search).toBe('?x=1'));
    window.history.forward();
    await settle(() => expect(window.history.state).toMatchObject({ __NA: true }));
    expect(result.current.ticket.current).toBeNull();
    expect(param('ticket')).toBeNull();
  });

  it('keeps the slots of other sheets in the entry it writes', () => {
    window.history.replaceState({ other: { kept: true } }, '', '/shop/tickets');
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    act(() => result.current.doc.open('PRD-0001'));
    expect(window.history.state).toMatchObject({ other: { kept: true } });
  });

  it('keeps only ticket keys from a stored entry', async () => {
    const { result } = renderHook(() => useTicketSheetHistory());
    act(() => result.current.ticket.open('TASK-0001'));
    window.history.pushState(
      { kodiTicket: { history: ['TASK-0004', '<b>x</b>', 'TASK-0005'], at: 9 } },
      '',
      '/shop/tickets?ticket=TASK-0005',
    );
    window.history.back();
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0001'));
    window.history.forward();
    await settle(() => expect(result.current.ticket.current).toBe('TASK-0005'));
    expect(result.current.ticket.history).toEqual(['TASK-0004', 'TASK-0005']);
    expect(result.current.ticket.at).toBe(1);
  });
});
