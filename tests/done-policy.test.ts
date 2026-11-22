import { describe, expect, it } from 'vitest';
import { assertDoneConfirmed } from '../src/commands/tickets.js';

describe("Done is the human's", () => {
  it('refuses Done without --human and KODI_HUMAN=1, naming the policy', () => {
    expect(() => assertDoneConfirmed('Done', undefined, {})).toThrow(/human's sign-off on merge/);
    expect(() => assertDoneConfirmed('Done', true, {})).toThrow(/KODI_HUMAN=1/);
    expect(() => assertDoneConfirmed('Done', undefined, { KODI_HUMAN: '1' })).toThrow();
  });

  it('allows Done with both', () => {
    expect(() => assertDoneConfirmed('Done', true, { KODI_HUMAN: '1' })).not.toThrow();
  });

  it('never stands in the way of any other status', () => {
    for (const s of ['Pending', 'In progress', 'To review'] as const)
      expect(() => assertDoneConfirmed(s, undefined, {})).not.toThrow();
  });
});
