import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { JsonStore } from '../JsonStore.mjs';

let tmpDir;
beforeEach(async () => { tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rfq-jsonstore-')); });
afterEach(async () => { await fs.rm(tmpDir, { recursive: true, force: true }); });

describe('JsonStore write failures', () => {
  it('rejects to the caller without raising an unhandled rejection, and keeps working', async () => {
    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      // A directory sitting where the file should be makes the final rename fail.
      const blocked = path.join(tmpDir, 'blocked.json');
      await fs.mkdir(blocked);
      await expect(JsonStore.writeAll(blocked, [{ id: 1 }])).rejects.toThrow();

      // Let any stray rejection surface.
      await new Promise((r) => setTimeout(r, 50));
      expect(unhandled).toEqual([]);

      // The queue for a failed file does not stay stuck, and other files are unaffected.
      const ok = path.join(tmpDir, 'ok.json');
      await JsonStore.writeAll(ok, [{ id: 2 }]);
      expect(await JsonStore.readAll(ok)).toEqual([{ id: 2 }]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('runs a failing write once, not twice', async () => {
    const blocked = path.join(tmpDir, 'blocked.json');
    await fs.mkdir(blocked);
    let calls = 0;
    const realWriteFile = fs.writeFile;
    fs.writeFile = (...args) => { calls += 1; return realWriteFile(...args); };
    try {
      await expect(JsonStore.writeAll(blocked, [])).rejects.toThrow();
    } finally {
      fs.writeFile = realWriteFile;
    }
    expect(calls).toBe(1);
  });
});
