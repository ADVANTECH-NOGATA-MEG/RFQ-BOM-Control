import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createStore } from '../SqliteStore.mjs';

let tmpDir;
beforeEach(async () => { tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rfq-sqlite-bk-')); });
afterEach(async () => { await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {}); });

describe('SqliteStore backupTo / restoreFrom', () => {
  it('snapshots the live database and restores it in place', async () => {
    const store = createStore(path.join(tmpDir, 'live.db'));
    store.upsert('users', { id: 'u1', name: 'Alice' }, { id: 'u1' });
    store.upsert('boms', { id: 'B1', top_part_no: 'P1' }, { id: 'B1', rfq_id: null });

    const snap = path.join(tmpDir, 'snap.db');
    await store.backupTo(snap);

    // Change live data after the snapshot.
    store.remove('users', 'id', 'u1');
    store.upsert('users', { id: 'u2', name: 'Bob' }, { id: 'u2' });
    store.remove('boms', 'id', 'B1');

    const tables = store.restoreFrom(snap);

    expect(tables).toEqual(expect.arrayContaining(['users', 'boms']));
    expect(store.readAll('users')).toEqual([{ id: 'u1', name: 'Alice' }]);
    expect(store.readAll('boms')).toEqual([{ id: 'B1', top_part_no: 'P1' }]);
    // The store keeps working (the attached snapshot was detached).
    store.upsert('users', { id: 'u3' }, { id: 'u3' });
    expect(store.readAll('users')).toHaveLength(2);
  });

  it('leaves live data untouched when the snapshot is not a database', async () => {
    const store = createStore(path.join(tmpDir, 'live.db'));
    store.upsert('users', { id: 'u1' }, { id: 'u1' });
    const bad = path.join(tmpDir, 'bad.db');
    await fs.writeFile(bad, 'this is not sqlite');

    expect(() => store.restoreFrom(bad)).toThrow();
    expect(store.readAll('users')).toEqual([{ id: 'u1' }]);
    store.upsert('users', { id: 'u2' }, { id: 'u2' }); // still usable, nothing left attached
    expect(store.readAll('users')).toHaveLength(2);
  });
});
