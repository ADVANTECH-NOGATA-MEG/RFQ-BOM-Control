# Backup Restore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a UI + API that lets users list available backup snapshots and restore live data from a selected one, with automatic pre-restore snapshot creation.

**Architecture:** New methods on `BackupService` handle listing and restoring (accepting paths as parameters for testability). Two new Express routes expose them. `DatabaseOpsService` and `DatabaseControl` consume the API. All user-visible strings go through the existing i18n system.

**Tech Stack:** Node.js ESM, Express, `node:fs/promises`, Vitest, React (JSX), existing `api.js` fetch wrapper, `t()` translator.

---

## File Map

| File | Change |
|---|---|
| `server/backup/BackupService.mjs` | Add `listBackups()`, `restoreFromBackup(name)` |
| `server/tests/backup.test.js` | **Create** — unit tests for the two new methods |
| `server/index.mjs` | Add `GET /api/backup/list`, `POST /api/backup/restore` |
| `src/services/DatabaseOpsService.js` | Add `listBackups()`, `restoreFromBackup(name)` |
| `src/i18n/locales/zh-TW/common.json` | Add 7 keys under `db.*` |
| `src/i18n/locales/en/common.json` | Add 7 keys under `db.*` |
| `src/i18n/locales/ja/common.json` | Add 7 keys under `db.*` |
| `src/pages/DatabaseControl.jsx` | Add "由備份復原" section |

---

## Task 1 — BackupService: listBackups + restoreFromBackup

**Files:**
- Modify: `server/backup/BackupService.mjs`
- Create: `server/tests/backup.test.js`

The two new methods accept `{ backupDir, dataDir }` as optional last argument (defaults to the real config paths) so tests can pass temp dirs without mocking the config module.

- [ ] **Step 1: Write the failing tests**

Create `server/tests/backup.test.js`:

```js
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { listBackups, restoreFromBackup } from '../backup/BackupService.mjs';

let tmpDir;

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rfq-backup-test-'));
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('listBackups', () => {
  it('returns empty array when backup dir is empty', async () => {
    const result = await listBackups({ backupDir: tmpDir });
    expect(result).toEqual([]);
  });

  it('returns entries sorted newest first', async () => {
    const backupDir = path.join(tmpDir, 'backups');
    await fs.mkdir(path.join(backupDir, '2026-05-29-startup'), { recursive: true });
    await fs.mkdir(path.join(backupDir, '2026-05-31-manual'), { recursive: true });
    await fs.mkdir(path.join(backupDir, '2026-05-30-scheduled'), { recursive: true });

    const result = await listBackups({ backupDir });
    expect(result.map(e => e.name)).toEqual([
      '2026-05-31-manual',
      '2026-05-30-scheduled',
      '2026-05-29-startup',
    ]);
  });

  it('ignores non-matching directory names and files', async () => {
    const backupDir = path.join(tmpDir, 'backups');
    await fs.mkdir(path.join(backupDir, '2026-05-31-startup'), { recursive: true });
    await fs.mkdir(path.join(backupDir, 'not-a-backup'), { recursive: true });
    await fs.writeFile(path.join(backupDir, '2026-05-31-startup', 'boms.json'), '[]');

    const result = await listBackups({ backupDir });
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('2026-05-31-startup');
    expect(result[0].date).toBe('2026-05-31');
    expect(result[0].label).toBe('startup');
    expect(result[0].files).toContain('boms.json');
  });
});

describe('restoreFromBackup', () => {
  it('copies backup files to dataDir and returns restored list', async () => {
    const backupDir = path.join(tmpDir, 'backups');
    const dataDir = path.join(tmpDir, 'data');
    const backupName = '2026-05-31-manual';
    const backupPath = path.join(backupDir, backupName);

    await fs.mkdir(backupPath, { recursive: true });
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(path.join(backupPath, 'boms.json'), '[{"id":"B1"}]');
    await fs.writeFile(path.join(backupPath, 'rfqs.json'), '[{"id":"R1"}]');

    const result = await restoreFromBackup(backupName, { backupDir, dataDir });

    expect(result.restored).toContain('boms.json');
    expect(result.restored).toContain('rfqs.json');
    const bomsContent = await fs.readFile(path.join(dataDir, 'boms.json'), 'utf8');
    expect(JSON.parse(bomsContent)).toEqual([{ id: 'B1' }]);
  });

  it('skips files missing from backup, does not delete live file', async () => {
    const backupDir = path.join(tmpDir, 'backups');
    const dataDir = path.join(tmpDir, 'data');
    const backupName = '2026-05-31-manual';

    await fs.mkdir(path.join(backupDir, backupName), { recursive: true });
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(path.join(dataDir, 'rfqs.json'), '[{"id":"live"}]');
    // rfqs.json NOT in backup

    const result = await restoreFromBackup(backupName, { backupDir, dataDir });

    expect(result.skipped).toContain('rfqs.json');
    const liveContent = await fs.readFile(path.join(dataDir, 'rfqs.json'), 'utf8');
    expect(JSON.parse(liveContent)).toEqual([{ id: 'live' }]);
  });

  it('rejects path traversal attempts', async () => {
    await expect(
      restoreFromBackup('../../../etc/passwd', { backupDir: tmpDir, dataDir: tmpDir })
    ).rejects.toThrow('Invalid backup name');
  });
});
```

- [ ] **Step 2: Run tests to confirm they all fail**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npx vitest run server/tests/backup.test.js
```

Expected: all tests FAIL because `listBackups` and `restoreFromBackup` are not exported yet.

- [ ] **Step 3: Implement listBackups and restoreFromBackup in BackupService.mjs**

Add the following exports to `server/backup/BackupService.mjs` — place them before the `BackupService` export object. Also add `DATA_FILES` import at top if needed (it is already defined in the file as a const):

```js
// ---- named exports for testing ----

export async function listBackups({ backupDir = BACKUP_DIR } = {}) {
  let entries;
  try {
    entries = await fs.readdir(backupDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const pattern = /^(\d{4}-\d{2}-\d{2})-(.+)$/;
  const results = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const match = entry.name.match(pattern);
    if (!match) continue;

    const [, date, label] = match;
    const folderPath = path.join(backupDir, entry.name);
    let files = [];
    try {
      const folderEntries = await fs.readdir(folderPath);
      files = folderEntries.filter(f => DATA_FILES.includes(f));
    } catch { /* skip unreadable */ }

    results.push({ name: entry.name, date, label, files });
  }

  return results.sort((a, b) => b.name.localeCompare(a.name));
}

export async function restoreFromBackup(name, { backupDir = BACKUP_DIR, dataDir = DATA_DIR } = {}) {
  if (path.basename(name) !== name || !name.match(/^\d{4}-\d{2}-\d{2}-.+$/)) {
    throw new Error('Invalid backup name');
  }

  const srcDir = path.join(backupDir, name);
  const restored = [];
  const skipped = [];

  for (const file of DATA_FILES) {
    const src = path.join(srcDir, file);
    const dest = path.join(dataDir, file);
    try {
      await fs.copyFile(src, dest);
      restored.push(file);
    } catch (e) {
      if (e.code === 'ENOENT') {
        skipped.push(file);
      } else {
        throw e;
      }
    }
  }

  return { restored, skipped };
}
```

Also update `BackupService.getStatus()` to expose `listBackups` and `restoreFromBackup` via the object (for the route handlers):

Add to the `BackupService` export object:

```js
  listBackups,
  restoreFromBackup,
```

- [ ] **Step 4: Run tests — expect pass**

```bash
npx vitest run server/tests/backup.test.js
```

Expected: all 5 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/backup/BackupService.mjs server/tests/backup.test.js
git commit -m "feat: add listBackups and restoreFromBackup to BackupService"
```

---

## Task 2 — Server routes: GET /api/backup/list + POST /api/backup/restore

**Files:**
- Modify: `server/index.mjs` (after the existing `/api/backup/enabled` block)

- [ ] **Step 1: Add the two routes**

In `server/index.mjs`, after the `POST /api/backup/enabled` block, add:

```js
app.get('/api/backup/list', async (_req, res) => {
  try {
    const list = await BackupService.listBackups();
    res.json({ data: list, error: null });
  } catch (e) {
    res.status(500).json({ data: null, error: e.message });
  }
});

app.post('/api/backup/restore', async (req, res) => {
  const { name } = req.body;
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ data: null, error: 'name is required' });
  }
  try {
    // pre-restore snapshot (best-effort — doesn't fail the restore if backup is disabled)
    const preSnap = await BackupService.triggerManual().catch(() => null);
    const result = await BackupService.restoreFromBackup(name);
    res.json({
      data: { ...result, preRestoreAt: preSnap?.at || null },
      error: null
    });
  } catch (e) {
    const status = e.message === 'Invalid backup name' ? 400 : 500;
    res.status(status).json({ data: null, error: e.message });
  }
});
```

- [ ] **Step 2: Smoke-test manually**

Make sure the server is running (`node server/index.mjs`), then:

```bash
curl -s http://127.0.0.1:3001/api/backup/list | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d['data']), 'backups')"
```

Expected: prints `N backups` (where N ≥ 0, not an error).

```bash
curl -s -X POST http://127.0.0.1:3001/api/backup/restore \
  -H "Content-Type: application/json" \
  -d '{"name":"../../../etc"}' | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['error'])"
```

Expected: prints `Invalid backup name`.

- [ ] **Step 3: Commit**

```bash
git add server/index.mjs
git commit -m "feat: add GET /api/backup/list and POST /api/backup/restore routes"
```

---

## Task 3 — DatabaseOpsService: client methods

**Files:**
- Modify: `src/services/DatabaseOpsService.js`

- [ ] **Step 1: Add listBackups and restoreFromBackup to the service object**

In `src/services/DatabaseOpsService.js`, add after `setBackupEnabled`:

```js
  async listBackups() {
    const res = await api.get('/api/backup/list');
    return res?.data || [];
  },

  async restoreFromBackup(name) {
    const res = await api.post('/api/backup/restore', { name });
    return res?.data || null;
  },
```

- [ ] **Step 2: Commit**

```bash
git add src/services/DatabaseOpsService.js
git commit -m "feat: add listBackups and restoreFromBackup to DatabaseOpsService"
```

---

## Task 4 — i18n keys (3 locales)

**Files:**
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/ja/common.json`

Add the following keys to the `db` object in each file, after the existing `backupToggleFailed` key.

- [ ] **Step 1: zh-TW**

In `src/i18n/locales/zh-TW/common.json`, after `"backupToggleFailed": "切換失敗：{message}"`:

```json
    "restoreTitle": "由備份復原",
    "selectBackup": "選擇備份快照...",
    "restoreButton": "執行復原",
    "restoring": "復原中...",
    "restoreSuccess": "復原完成。復原前快照已建立：{preRestoreAt}",
    "restoreFailed": "復原失敗：{message}",
    "noBackupsFound": "找不到任何備份快照。"
```

- [ ] **Step 2: en**

In `src/i18n/locales/en/common.json`, after `"backupToggleFailed": "Toggle failed: {message}"`:

```json
    "restoreTitle": "Restore from Backup",
    "selectBackup": "Select a backup snapshot...",
    "restoreButton": "Restore",
    "restoring": "Restoring...",
    "restoreSuccess": "Restore complete. Pre-restore snapshot created at: {preRestoreAt}",
    "restoreFailed": "Restore failed: {message}",
    "noBackupsFound": "No backup snapshots found."
```

- [ ] **Step 3: ja**

In `src/i18n/locales/ja/common.json`, after `"backupToggleFailed": "切替失敗：{message}"`:

```json
    "restoreTitle": "バックアップから復元",
    "selectBackup": "バックアップスナップショットを選択...",
    "restoreButton": "復元を実行",
    "restoring": "復元中...",
    "restoreSuccess": "復元完了。復元前スナップショット作成日時：{preRestoreAt}",
    "restoreFailed": "復元失敗：{message}",
    "noBackupsFound": "バックアップスナップショットが見つかりません。"
```

- [ ] **Step 4: Verify i18n completeness check passes**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node scripts/check_i18n_completeness.mjs
```

Expected: no missing keys reported (or only pre-existing gaps, not the 7 new ones).

- [ ] **Step 5: Commit**

```bash
git add src/i18n/locales/zh-TW/common.json src/i18n/locales/en/common.json src/i18n/locales/ja/common.json
git commit -m "feat: add backup restore i18n keys to all 3 locales"
```

---

## Task 5 — DatabaseControl.jsx: restore section

**Files:**
- Modify: `src/pages/DatabaseControl.jsx`

- [ ] **Step 1: Add state variables**

In `DatabaseControl.jsx`, add after the `snapshotMessage` state:

```js
const [backupList, setBackupList] = useState([]);
const [selectedBackup, setSelectedBackup] = useState('');
const [isRestoring, setIsRestoring] = useState(false);
const [restoreMessage, setRestoreMessage] = useState('');
```

- [ ] **Step 2: Load backup list on mount**

In the `load()` function inside `useEffect`, add `DatabaseOpsService.listBackups().catch(() => [])` to the `Promise.all`:

```js
const [healthResult, tableStatsResult, auditLogs, backupStatus, backupListResult] = await Promise.all([
  DatabaseOpsService.getHealth(),
  DatabaseOpsService.getTableStats(),
  AuditService.getLogs({}),
  DatabaseOpsService.getBackupStatus().catch(() => null),
  DatabaseOpsService.listBackups().catch(() => []),
]);
```

Then after the existing `if (backupStatus)` block:

```js
setBackupList(backupListResult);
```

- [ ] **Step 3: Add handleRestore handler**

Add after `handleCreateSnapshot`:

```js
const handleRestore = async () => {
  if (!selectedBackup) return;
  setIsRestoring(true);
  setRestoreMessage('');
  try {
    const result = await DatabaseOpsService.restoreFromBackup(selectedBackup);
    const ts = result?.preRestoreAt
      ? new Date(result.preRestoreAt).toLocaleString()
      : '--';
    setRestoreMessage(t('db.restoreSuccess', { preRestoreAt: ts }, language));
    // refresh backup list so pre-restore snapshot appears
    const updated = await DatabaseOpsService.listBackups().catch(() => []);
    setBackupList(updated);
  } catch (error) {
    setRestoreMessage(
      t('db.restoreFailed', { message: error?.message || t('auth.unknownError', {}, language) }, language)
    );
  } finally {
    setIsRestoring(false);
  }
};
```

- [ ] **Step 4: Add the restore section JSX**

Add a new `<section>` after the backup snapshot section (before the recentAuditSummary section):

```jsx
<section style={cardStyle}>
  <h3 style={headingStyle}>{t('db.restoreTitle', {}, language)}</h3>
  {backupList.length === 0 ? (
    <p style={{ margin: '0.5rem 0' }}>{t('db.noBackupsFound', {}, language)}</p>
  ) : (
    <>
      <select
        value={selectedBackup}
        onChange={(e) => { setSelectedBackup(e.target.value); setRestoreMessage(''); }}
        style={{
          display: 'block',
          marginTop: '0.5rem',
          padding: '0.45rem 0.6rem',
          borderRadius: '8px',
          border: '1px solid var(--glass-border)',
          width: '100%',
          maxWidth: '400px',
          fontSize: '0.9rem',
        }}
      >
        <option value="">{t('db.selectBackup', {}, language)}</option>
        {backupList.map((b) => (
          <option key={b.name} value={b.name}>
            {b.date} ({b.label}) — {b.files.length} files
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={handleRestore}
        disabled={!selectedBackup || isRestoring}
        style={{ ...buttonStyle, marginTop: '0.5rem' }}
      >
        {isRestoring ? t('db.restoring', {}, language) : t('db.restoreButton', {}, language)}
      </button>
    </>
  )}
  {restoreMessage && (
    <p style={{ margin: '0.5rem 0 0' }}>{restoreMessage}</p>
  )}
</section>
```

- [ ] **Step 5: Run the test suite to make sure nothing is broken**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npx vitest run --passWithNoTests
```

Expected: all tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/pages/DatabaseControl.jsx
git commit -m "feat: add restore-from-backup section to DatabaseControl page"
```

---

## Task 6 — Manual verification

- [ ] **Step 1: Restart the server**

```bash
# kill any running instance on 3001, then start fresh
kill $(lsof -ti:3001) 2>/dev/null; sleep 1
cd "/Users/minorumba/Documents/Antigravity/RFQ control system" && node server/index.mjs &
```

- [ ] **Step 2: Verify backup list API**

```bash
curl -s http://127.0.0.1:3001/api/backup/list | python3 -c "
import json, sys
d = json.load(sys.stdin)
for b in d['data']:
    print(b['name'], b['files'])
"
```

Expected: list of backup folders printed, each with a non-empty files array.

- [ ] **Step 3: Open the app and navigate to Database Control**

Open `http://127.0.0.1:5174` in the browser. Go to the Database Control page.

Verify:
- "由備份復原" section appears
- Dropdown lists the available snapshots, newest first
- Selecting one and clicking "執行復原" triggers the restore
- Success message shows the pre-restore timestamp
- Dropdown list refreshes to include the new `pre-restore` snapshot

- [ ] **Step 4: Verify path traversal is blocked**

```bash
curl -s -X POST http://127.0.0.1:3001/api/backup/restore \
  -H "Content-Type: application/json" \
  -d '{"name":"../../etc/passwd"}' | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['error'])"
```

Expected: `Invalid backup name`
