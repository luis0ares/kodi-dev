// The watch of a project's HLD folder: any change anywhere in the tree pokes the
// subscribers of that tree, once per burst, and of no other tree.

import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEBOUNCE_MS, dispose, fingerprint, subscribe } from '@/lib/watch/tree-watch';
import { delay, waitUntil } from './helpers';

afterEach(dispose);

const tree = () => mkdtempSync(join(tmpdir(), 'kodi-hld-'));

/** Write a file the way the CLI does: a temporary file, then a rename over the target. */
function atomicWrite(path: string, text: string): void {
  writeFileSync(`${path}.tmp`, text);
  renameSync(`${path}.tmp`, path);
}

describe('fingerprint', () => {
  it('moves when a file is created, replaced or removed, at any depth', async () => {
    const dir = tree();
    const empty = fingerprint(dir);
    mkdirSync(join(dir, '0001-billing', 'tickets'), { recursive: true });
    const file = join(dir, '0001-billing', 'tickets', 'task-0001-x.md');
    atomicWrite(file, 'status: Pending\n');
    const created = fingerprint(dir);
    expect(created).not.toBe(empty);
    await delay(15);
    atomicWrite(file, 'status: Done\n');
    const replaced = fingerprint(dir);
    expect(replaced).not.toBe(created);
    rmSync(file);
    expect(fingerprint(dir)).not.toBe(replaced);
  });

  it('is the empty summary for a folder that is not there', () => {
    expect(fingerprint(join(tree(), 'missing'))).toBe('0:0');
  });
});

describe('subscribe', () => {
  it('pokes on a ticket written deep in the tree, once for the burst', async () => {
    const dir = tree();
    mkdirSync(join(dir, '0001-billing', 'tickets'), { recursive: true });
    let poked = 0;
    subscribe(() => poked++, dir);
    await delay(50);
    atomicWrite(join(dir, '0001-billing', 'tickets', 'task-0001-x.md'), 'a');
    atomicWrite(join(dir, '0001-billing', 'tickets', 'task-0002-y.md'), 'b');
    expect(await waitUntil(() => poked > 0)).toBe(true);
    await delay(DEBOUNCE_MS + 100);
    expect(poked).toBe(1);
  });

  it('pokes when a new HLD folder appears', async () => {
    const dir = tree();
    let poked = 0;
    subscribe(() => poked++, dir);
    await delay(50);
    mkdirSync(join(dir, '0002-notifications'));
    atomicWrite(join(dir, '0002-notifications', 'hld-0002-notifications.md'), 'x');
    expect(await waitUntil(() => poked > 0)).toBe(true);
  });

  it('pokes only the subscribers of the tree that changed', async () => {
    const a = tree();
    const b = tree();
    let pokedA = 0;
    let pokedB = 0;
    subscribe(() => pokedA++, a);
    subscribe(() => pokedB++, b);
    await delay(50);
    atomicWrite(join(a, 'hld.md'), 'x');
    expect(await waitUntil(() => pokedA > 0)).toBe(true);
    await delay(DEBOUNCE_MS + 100);
    expect(pokedB).toBe(0);
  });

  it('stops poking after unsubscribe, which is safe to call twice', async () => {
    const dir = tree();
    let poked = 0;
    const off = subscribe(() => poked++, dir);
    off();
    off();
    atomicWrite(join(dir, 'hld.md'), 'x');
    await delay(DEBOUNCE_MS + 200);
    expect(poked).toBe(0);
  });

  it('keeps going when a subscriber throws', async () => {
    const dir = tree();
    let poked = 0;
    subscribe(() => {
      throw new Error('boom');
    }, dir);
    subscribe(() => poked++, dir);
    await delay(50);
    atomicWrite(join(dir, 'hld.md'), 'x');
    expect(await waitUntil(() => poked > 0)).toBe(true);
  });

  it('waits for a folder that does not exist yet', async () => {
    const dir = join(tree(), 'docs', 'hld');
    let poked = 0;
    subscribe(() => poked++, dir);
    mkdirSync(dir, { recursive: true });
    atomicWrite(join(dir, 'hld.md'), 'x');
    expect(await waitUntil(() => poked > 0, 4000)).toBe(true);
  });
});
