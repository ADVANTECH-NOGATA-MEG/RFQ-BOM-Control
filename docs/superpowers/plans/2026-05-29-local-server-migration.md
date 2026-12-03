# Local Server Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Supabase + localStorage/IndexedDB with an Express server that persists all data to disk JSON files, adds scheduled backups, and provides a smart-merge UI for conflicting imports.

**Architecture:** Express server (`server/`) serves all data from `data/*.json` via REST API. Frontend services are rewritten to call `http://127.0.0.1:3000/api/*`. Smart merge detects field-level conflicts on import and presents them to the user before saving.

**Tech Stack:** Node.js 18+, Express 4, node-cron, React 19, Vite 7

---

## File Map

### Server (new/rewritten)
| File | Action | Responsibility |
|------|--------|----------------|
| `server/config.mjs` | Create | All server settings (port, paths, backup toggle) |
| `server/data/JsonStore.mjs` | Create | Atomic JSON read/write for all data files |
| `server/backup/BackupService.mjs` | Create | Scheduled + on-startup file copy, retention cleanup |
| `server/routes/boms.mjs` | Create | `/api/boms` CRUD + batch-delete + import |
| `server/routes/rfqs.mjs` | Create | `/api/rfqs` CRUD + batch-delete |
| `server/routes/materials.mjs` | Create | `/api/materials` CRUD + batch-delete + preview-merge |
| `server/routes/users.mjs` | Create | `/api/users` CRUD |
| `server/routes/roles.mjs` | Create | `/api/roles` CRUD |
| `server/routes/audit.mjs` | Create | `/api/audit` append + paginated read |
| `server/index.mjs` | Rewrite | Express entry, mounts all routes, starts backup |

### Frontend (modified)
| File | Action | Responsibility |
|------|--------|----------------|
| `src/services/api.js` | Create | Fetch wrapper reading `VITE_API_BASE_URL` |
| `src/services/BOMService.js` | Rewrite | All calls → `/api/boms`, remove Supabase/localStorage |
| `src/services/StorageService.js` | Rewrite | All calls → `/api/rfqs`, remove Supabase/localStorage |
| `src/services/MaterialService.js` | Rewrite | All calls → `/api/materials`, remove IndexedDB/Supabase |
| `src/services/UserService.js` | Rewrite | All calls → `/api/users`, remove localStorage |
| `src/services/RoleService.js` | Rewrite | All calls → `/api/roles`, remove localStorage |
| `src/services/AuditService.js` | Rewrite | All calls → `/api/audit`, remove Supabase |
| `src/services/DatabaseOpsService.js` | Rewrite | Health + backup via `/api/health`, `/api/backup/*` |
| `src/components/MergeConflictModal.jsx` | Create | Side-by-side conflict review UI for imports |
| `src/pages/Materials.jsx` | Modify | Wire smart merge preview before import commit |
| `src/pages/BOMManagement.jsx` | Modify | Wire smart merge preview before BOM import |

### Config
| File | Action | Change |
|------|--------|--------|
| `package.json` | Modify | Add `express`, `node-cron`; update `dev:internal` script |
| `.env.local` | Modify | Add `VITE_API_BASE_URL=http://127.0.0.1:3000` |
| `vite.config.js` | Modify | Expose `VITE_API_BASE_URL` |

---

## Task 1: Install Dependencies

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install server packages**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npm install express node-cron
```

Expected: `express` and `node-cron` appear in `dependencies` in `package.json`.

- [ ] **Step 2: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add express and node-cron dependencies"
```

---

## Task 2: Server Config + JsonStore

**Files:**
- Create: `server/config.mjs`
- Create: `server/data/JsonStore.mjs`

- [ ] **Step 1: Write failing test for JsonStore**

Create `server/data/__tests__/JsonStore.test.mjs`:

```js
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { JsonStore } from '../JsonStore.mjs';

let tmpDir;
test.beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rfq-test-'));
});
test.afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('readAll returns [] for missing file', async () => {
  const file = path.join(tmpDir, 'test.json');
  const result = await JsonStore.readAll(file);
  assert.deepStrictEqual(result, []);
});

test('writeAll + readAll roundtrip', async () => {
  const file = path.join(tmpDir, 'test.json');
  const rows = [{ id: '1', name: 'alpha' }, { id: '2', name: 'beta' }];
  await JsonStore.writeAll(file, rows);
  const result = await JsonStore.readAll(file);
  assert.deepStrictEqual(result, rows);
});

test('upsert inserts new record', async () => {
  const file = path.join(tmpDir, 'test.json');
  await JsonStore.upsert(file, 'id', { id: 'x', value: 1 });
  const result = await JsonStore.readAll(file);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'x');
});

test('upsert replaces existing record by id', async () => {
  const file = path.join(tmpDir, 'test.json');
  await JsonStore.upsert(file, 'id', { id: 'x', value: 1 });
  await JsonStore.upsert(file, 'id', { id: 'x', value: 2 });
  const result = await JsonStore.readAll(file);
  assert.equal(result.length, 1);
  assert.equal(result[0].value, 2);
});

test('remove deletes record by id', async () => {
  const file = path.join(tmpDir, 'test.json');
  await JsonStore.upsert(file, 'id', { id: 'x', value: 1 });
  await JsonStore.upsert(file, 'id', { id: 'y', value: 2 });
  await JsonStore.remove(file, 'id', 'x');
  const result = await JsonStore.readAll(file);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'y');
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node --test server/data/__tests__/JsonStore.test.mjs
```

Expected: FAIL with "Cannot find module"

- [ ] **Step 3: Create server/config.mjs**

```js
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');
export const BACKUP_DIR = path.join(ROOT_DIR, 'data', 'backups');
export const BACKUP_RETAIN_DAYS = 30;
export const PORT = Number(process.env.PORT || 3000);
export const HOST = process.env.HOST || '0.0.0.0';
export const BACKUP_ENABLED = process.env.BACKUP_ENABLED !== 'false';
export const BACKUP_CRON = process.env.BACKUP_CRON || '0 2 * * *';
```

- [ ] **Step 4: Create server/data/JsonStore.mjs**

```js
import fs from 'node:fs/promises';
import path from 'node:path';

const ensureDir = (file) => fs.mkdir(path.dirname(file), { recursive: true });

export const JsonStore = {
  async readAll(file) {
    await ensureDir(file);
    try {
      const raw = await fs.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
  },

  async writeAll(file, rows) {
    await ensureDir(file);
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(Array.isArray(rows) ? rows : [], null, 2) + '\n', 'utf8');
    await fs.rename(tmp, file);
  },

  async upsert(file, idField, record) {
    const rows = await this.readAll(file);
    const idx = rows.findIndex((r) => r[idField] === record[idField]);
    if (idx >= 0) {
      rows[idx] = { ...rows[idx], ...record };
    } else {
      rows.push(record);
    }
    await this.writeAll(file, rows);
    return record;
  },

  async remove(file, idField, idValue) {
    const rows = await this.readAll(file);
    const next = rows.filter((r) => r[idField] !== idValue);
    await this.writeAll(file, next);
    return rows.length - next.length;
  }
};
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
node --test server/data/__tests__/JsonStore.test.mjs
```

Expected: all 5 tests PASS

- [ ] **Step 6: Commit**

```bash
git add server/config.mjs server/data/JsonStore.mjs server/data/__tests__/JsonStore.test.mjs
git commit -m "feat: add server config and JsonStore atomic JSON layer"
```

---

## Task 3: BackupService

**Files:**
- Create: `server/backup/BackupService.mjs`

- [ ] **Step 1: Create server/backup/BackupService.mjs**

```js
import fs from 'node:fs/promises';
import path from 'node:path';
import cron from 'node-cron';
import { DATA_DIR, BACKUP_DIR, BACKUP_RETAIN_DAYS, BACKUP_ENABLED, BACKUP_CRON } from '../config.mjs';

const DATA_FILES = ['boms.json', 'rfqs.json', 'materials.json', 'users.json', 'roles.json', 'audit.json'];

async function copySnapshot(label) {
  if (!BACKUP_ENABLED) return null;
  const dateStr = new Date().toISOString().slice(0, 10);
  const dest = path.join(BACKUP_DIR, `${dateStr}-${label}`);
  await fs.mkdir(dest, { recursive: true });

  const copied = [];
  for (const file of DATA_FILES) {
    const src = path.join(DATA_DIR, file);
    try {
      await fs.copyFile(src, path.join(dest, file));
      copied.push(file);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }

  await pruneOldBackups();
  return { dest, copied, at: new Date().toISOString() };
}

async function pruneOldBackups() {
  let entries;
  try {
    entries = await fs.readdir(BACKUP_DIR, { withFileTypes: true });
  } catch {
    return;
  }

  const cutoff = Date.now() - BACKUP_RETAIN_DAYS * 24 * 60 * 60 * 1000;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dateMatch = entry.name.match(/^(\d{4}-\d{2}-\d{2})/);
    if (!dateMatch) continue;
    if (new Date(dateMatch[1]).getTime() < cutoff) {
      await fs.rm(path.join(BACKUP_DIR, entry.name), { recursive: true, force: true });
    }
  }
}

let _lastBackup = null;

export const BackupService = {
  async runStartupBackup() {
    _lastBackup = await copySnapshot('startup');
    if (_lastBackup) console.log(`[backup] startup snapshot: ${_lastBackup.dest}`);
    return _lastBackup;
  },

  scheduleDailyBackup() {
    if (!BACKUP_ENABLED) return;
    cron.schedule(BACKUP_CRON, async () => {
      _lastBackup = await copySnapshot('scheduled');
      if (_lastBackup) console.log(`[backup] scheduled snapshot: ${_lastBackup.dest}`);
    });
  },

  async triggerManual() {
    _lastBackup = await copySnapshot('manual');
    return _lastBackup;
  },

  getStatus() {
    return {
      enabled: BACKUP_ENABLED,
      cron: BACKUP_CRON,
      retainDays: BACKUP_RETAIN_DAYS,
      lastBackup: _lastBackup
    };
  }
};
```

- [ ] **Step 2: Commit**

```bash
git add server/backup/BackupService.mjs
git commit -m "feat: add BackupService with scheduled and manual backup"
```

---

## Task 4: Express Routes — BOMs

**Files:**
- Create: `server/routes/boms.mjs`

- [ ] **Step 1: Create server/routes/boms.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'boms.json');

const normalizeBom = (p = {}) => ({
  id: String(p.id || '').trim(),
  name: String(p.name || '').trim(),
  top_part_no: String(p.top_part_no || p.topPartNo || '').trim(),
  description: String(p.description || '').trim(),
  version: String(p.version || 'V1').trim(),
  status: String(p.status || 'Prototype').trim(),
  items: Array.isArray(p.items) ? p.items : [],
  change_log: Array.isArray(p.change_log || p.changeLog) ? (p.change_log || p.changeLog) : [],
  saved_by: String(p.saved_by || p.savedBy || 'system').trim(),
  updated_at: new Date().toISOString()
});

// GET /api/boms
router.get('/', async (req, res) => {
  const rows = await JsonStore.readAll(FILE);
  const kw = String(req.query.keyword || '').trim().toLowerCase();
  const filtered = kw
    ? rows.filter((b) => [b.id, b.name, b.top_part_no, b.description].some((f) => String(f || '').toLowerCase().includes(kw)))
    : rows;
  res.json({ data: filtered, meta: { total: filtered.length }, error: null });
});

// GET /api/boms/count
router.get('/count', async (_req, res) => {
  const rows = await JsonStore.readAll(FILE);
  res.json({ count: rows.length });
});

// GET /api/boms/:id
router.get('/:id', async (req, res) => {
  const rows = await JsonStore.readAll(FILE);
  const match = rows.find((b) => b.id === decodeURIComponent(req.params.id));
  if (!match) return res.status(404).json({ data: null, error: 'Not found' });
  res.json({ data: match, error: null });
});

// POST /api/boms
router.post('/', async (req, res) => {
  const bom = normalizeBom(req.body);
  if (!bom.id || !bom.top_part_no) return res.status(400).json({ error: 'id and top_part_no required' });
  await JsonStore.upsert(FILE, 'id', bom);
  res.json({ data: bom, error: null });
});

// POST /api/boms/import
router.post('/import', async (req, res) => {
  const incoming = Array.isArray(req.body?.boms) ? req.body.boms : [];
  const boms = incoming.map(normalizeBom).filter((b) => b.id && b.top_part_no);
  const rows = await JsonStore.readAll(FILE);
  const map = new Map(rows.map((b) => [b.id, b]));
  boms.forEach((b) => map.set(b.id, { ...(map.get(b.id) || {}), ...b }));
  await JsonStore.writeAll(FILE, Array.from(map.values()));
  res.json({ data: boms, meta: { importedCount: boms.length }, error: null });
});

// DELETE /api/boms/:id
router.delete('/:id', async (req, res) => {
  const deleted = await JsonStore.remove(FILE, 'id', decodeURIComponent(req.params.id));
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

// POST /api/boms/batch-delete
router.post('/batch-delete', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const rows = await JsonStore.readAll(FILE);
  const next = rows.filter((b) => !ids.includes(b.id));
  await JsonStore.writeAll(FILE, next);
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

export default router;
```

- [ ] **Step 2: Commit**

```bash
git add server/routes/boms.mjs
git commit -m "feat: add /api/boms Express route"
```

---

## Task 5: Express Routes — RFQs

**Files:**
- Create: `server/routes/rfqs.mjs`

- [ ] **Step 1: Create server/routes/rfqs.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'rfqs.json');

const key = (id, version) => `${id}::${version}`;

// GET /api/rfqs
router.get('/', async (_req, res) => {
  const rows = await JsonStore.readAll(FILE);
  res.json({ data: rows, error: null });
});

// POST /api/rfqs  (upsert by id+version)
router.post('/', async (req, res) => {
  const r = req.body;
  if (!r?.id || !r?.version) return res.status(400).json({ error: 'id and version required' });
  const rows = await JsonStore.readAll(FILE);
  const idx = rows.findIndex((x) => key(x.id, x.version) === key(r.id, r.version));
  if (idx >= 0) {
    rows[idx] = { ...rows[idx], ...r };
  } else {
    rows.push(r);
  }
  await JsonStore.writeAll(FILE, rows);
  res.json({ data: r, error: null });
});

// DELETE /api/rfqs/:id/:version
router.delete('/:id/:version', async (req, res) => {
  const { id, version } = req.params;
  const rows = await JsonStore.readAll(FILE);
  const next = rows.filter((r) => key(r.id, r.version) !== key(id, version));
  await JsonStore.writeAll(FILE, next);
  res.json({ data: null, meta: { deleted: rows.length - next.length > 0 }, error: null });
});

// POST /api/rfqs/batch-delete
router.post('/batch-delete', async (req, res) => {
  const selections = Array.isArray(req.body?.selections) ? req.body.selections : [];
  const keys = new Set(selections.map((s) => key(s.id, s.version)));
  const rows = await JsonStore.readAll(FILE);
  const next = rows.filter((r) => !keys.has(key(r.id, r.version)));
  await JsonStore.writeAll(FILE, next);
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

export default router;
```

- [ ] **Step 2: Commit**

```bash
git add server/routes/rfqs.mjs
git commit -m "feat: add /api/rfqs Express route"
```

---

## Task 6: Express Routes — Materials (with smart merge preview)

**Files:**
- Create: `server/routes/materials.mjs`

- [ ] **Step 1: Create server/routes/materials.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'materials.json');

const CONFLICT_FIELDS = ['description', 'currentPrice', 'currency', 'vendor', 'category'];

function detectConflicts(existing, incoming) {
  const map = new Map(existing.map((r) => [r.partNo, r]));
  const toAdd = [], toUpdate = [], conflicts = [];

  for (const item of incoming) {
    const current = map.get(item.partNo);
    if (!current) {
      toAdd.push(item);
    } else {
      const changed = CONFLICT_FIELDS.filter((f) => {
        const a = String(current[f] ?? '').trim();
        const b = String(item[f] ?? '').trim();
        return a !== b && b !== '';
      });
      if (changed.length > 0) {
        conflicts.push({ partNo: item.partNo, current, incoming: item, changedFields: changed });
      } else {
        toUpdate.push(item);
      }
    }
  }

  return { toAdd, toUpdate, conflicts };
}

// GET /api/materials
router.get('/', async (req, res) => {
  const rows = await JsonStore.readAll(FILE);
  const kw = String(req.query.keyword || '').trim().toLowerCase();
  const filtered = kw
    ? rows.filter((r) =>
        [r.partNo, r.mpn, r.description, r.vendor, r.category].some((f) =>
          String(f || '').toLowerCase().includes(kw)
        )
      )
    : rows;
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(500, Math.max(1, Number(req.query.pageSize || 50)));
  const start = (page - 1) * pageSize;
  res.json({
    data: filtered.slice(start, start + pageSize),
    meta: { total: filtered.length, page, pageSize },
    error: null
  });
});

// POST /api/materials  (upsert single)
router.post('/', async (req, res) => {
  const m = req.body;
  if (!m?.partNo) return res.status(400).json({ error: 'partNo required' });
  await JsonStore.upsert(FILE, 'partNo', { ...m, updatedAt: new Date().toISOString() });
  res.json({ data: m, error: null });
});

// POST /api/materials/preview-merge  — returns conflicts before committing
router.post('/preview-merge', async (req, res) => {
  const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
  const existing = await JsonStore.readAll(FILE);
  const result = detectConflicts(existing, incoming);
  res.json({ data: result, error: null });
});

// POST /api/materials/import  — commit resolved items
router.post('/import', async (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const existing = await JsonStore.readAll(FILE);
  const map = new Map(existing.map((r) => [r.partNo, r]));
  const now = new Date().toISOString();
  items.forEach((m) => {
    if (!m?.partNo) return;
    map.set(m.partNo, { ...(map.get(m.partNo) || {}), ...m, updatedAt: now });
  });
  await JsonStore.writeAll(FILE, Array.from(map.values()));
  res.json({ data: null, meta: { importedCount: items.length }, error: null });
});

// DELETE /api/materials/:partNo
router.delete('/:partNo', async (req, res) => {
  const deleted = await JsonStore.remove(FILE, 'partNo', decodeURIComponent(req.params.partNo));
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

// POST /api/materials/batch-delete
router.post('/batch-delete', async (req, res) => {
  const partNos = Array.isArray(req.body?.partNos) ? req.body.partNos.map(String) : [];
  const rows = await JsonStore.readAll(FILE);
  const next = rows.filter((r) => !partNos.includes(r.partNo));
  await JsonStore.writeAll(FILE, next);
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

// POST /api/materials/clear
router.post('/clear', async (_req, res) => {
  await JsonStore.writeAll(FILE, []);
  res.json({ data: null, meta: { cleared: true }, error: null });
});

export default router;
```

- [ ] **Step 2: Commit**

```bash
git add server/routes/materials.mjs
git commit -m "feat: add /api/materials route with smart merge preview"
```

---

## Task 7: Express Routes — Users, Roles, Audit

**Files:**
- Create: `server/routes/users.mjs`
- Create: `server/routes/roles.mjs`
- Create: `server/routes/audit.mjs`

- [ ] **Step 1: Create server/routes/users.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'users.json');

const DEFAULT_ADMIN = {
  id: 'usr-admin',
  name: 'Administrator',
  username: 'admin',
  email: '',
  password: btoa('admin'),
  role: 'admin',
  created_at: new Date().toISOString()
};

async function getUsers() {
  const rows = await JsonStore.readAll(FILE);
  if (!rows.length) {
    await JsonStore.writeAll(FILE, [DEFAULT_ADMIN]);
    return [DEFAULT_ADMIN];
  }
  return rows;
}

router.get('/', async (_req, res) => {
  res.json({ data: await getUsers(), error: null });
});

router.post('/', async (req, res) => {
  const user = req.body;
  if (!user?.id || !user?.username) return res.status(400).json({ error: 'id and username required' });
  await JsonStore.upsert(FILE, 'id', user);
  res.json({ data: user, error: null });
});

router.delete('/:id', async (req, res) => {
  const deleted = await JsonStore.remove(FILE, 'id', req.params.id);
  if (!deleted) {
    // Never leave zero users
    const rows = await getUsers();
    if (!rows.length) await JsonStore.writeAll(FILE, [DEFAULT_ADMIN]);
  }
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

export default router;
```

- [ ] **Step 2: Create server/routes/roles.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'roles.json');

const DEFAULT_ROLES = [
  { id: 'admin', name: 'Admin', permissions: { canEditRFQ: true, canDeleteRFQ: true, canManageUsers: true, canManageRoles: true, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: true, canApproveLevel3: true, canFinalizeApproval: true, canRejectRFQ: true } },
  { id: 'pm', name: 'PM', permissions: { canEditRFQ: true, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: true } },
  { id: 'user', name: 'User', permissions: { canEditRFQ: true, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } },
  { id: 'viewer', name: 'Viewer', permissions: { canEditRFQ: false, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: false, canViewMaterials: true, canEditMaterials: false, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: false, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } }
];

async function getRoles() {
  const rows = await JsonStore.readAll(FILE);
  if (!rows.length) {
    await JsonStore.writeAll(FILE, DEFAULT_ROLES);
    return DEFAULT_ROLES;
  }
  return rows;
}

router.get('/', async (_req, res) => {
  res.json({ data: await getRoles(), error: null });
});

router.post('/', async (req, res) => {
  const role = req.body;
  if (!role?.id) return res.status(400).json({ error: 'id required' });
  await JsonStore.upsert(FILE, 'id', role);
  res.json({ data: role, error: null });
});

router.delete('/:id', async (req, res) => {
  const deleted = await JsonStore.remove(FILE, 'id', req.params.id);
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

export default router;
```

- [ ] **Step 3: Create server/routes/audit.mjs**

```js
import { Router } from 'express';
import path from 'node:path';
import { DATA_DIR } from '../config.mjs';
import { JsonStore } from '../data/JsonStore.mjs';

const router = Router();
const FILE = path.join(DATA_DIR, 'audit.json');

router.get('/', async (req, res) => {
  const rows = await JsonStore.readAll(FILE);
  const { user, action, dateFrom, dateTo } = req.query;
  let filtered = rows;
  if (user) filtered = filtered.filter((r) => String(r.user_name || '').toLowerCase().includes(String(user).toLowerCase()));
  if (action && action !== 'All') filtered = filtered.filter((r) => r.action === action);
  if (dateFrom) filtered = filtered.filter((r) => r.timestamp >= new Date(dateFrom).toISOString());
  if (dateTo) {
    const dTo = new Date(dateTo);
    dTo.setHours(23, 59, 59, 999);
    filtered = filtered.filter((r) => r.timestamp <= dTo.toISOString());
  }
  filtered.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  res.json({ data: filtered, error: null });
});

router.post('/', async (req, res) => {
  const log = req.body;
  if (!log?.id) return res.status(400).json({ error: 'id required' });
  await JsonStore.upsert(FILE, 'id', log);
  res.json({ data: log, error: null });
});

export default router;
```

- [ ] **Step 4: Commit**

```bash
git add server/routes/users.mjs server/routes/roles.mjs server/routes/audit.mjs
git commit -m "feat: add /api/users, /api/roles, /api/audit routes"
```

---

## Task 8: Rewrite server/index.mjs as Express Entry

**Files:**
- Rewrite: `server/index.mjs` (was `server/bom-api-server.mjs`)

- [ ] **Step 1: Rewrite server/index.mjs**

```js
import express from 'express';
import { PORT, HOST } from './config.mjs';
import { BackupService } from './backup/BackupService.mjs';
import bomsRouter from './routes/boms.mjs';
import rfqsRouter from './routes/rfqs.mjs';
import materialsRouter from './routes/materials.mjs';
import usersRouter from './routes/users.mjs';
import rolesRouter from './routes/roles.mjs';
import auditRouter from './routes/audit.mjs';

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});
app.options('*', (_req, res) => res.sendStatus(204));

app.get('/api/health', (_req, res) => {
  res.json({ data: { ok: true, service: 'rfq-api', ts: new Date().toISOString() }, error: null });
});

app.get('/api/backup/status', (_req, res) => {
  res.json({ data: BackupService.getStatus(), error: null });
});

app.post('/api/backup/trigger', async (_req, res) => {
  try {
    const result = await BackupService.triggerManual();
    res.json({ data: result, error: null });
  } catch (e) {
    res.status(500).json({ data: null, error: e.message });
  }
});

app.use('/api/boms', bomsRouter);
app.use('/api/rfqs', rfqsRouter);
app.use('/api/materials', materialsRouter);
app.use('/api/users', usersRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/audit', auditRouter);

// Legacy BOM paths (keeps existing Electron builds working)
app.use('/boms', bomsRouter);

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

app.listen(PORT, HOST, async () => {
  console.log(`[rfq-api] http://${HOST}:${PORT}`);
  await BackupService.runStartupBackup();
  BackupService.scheduleDailyBackup();
});
```

- [ ] **Step 2: Update package.json scripts**

In `package.json`, change:
```json
"dev:api": "node server/bom-api-server.mjs",
"dev:internal": "concurrently \"node server/bom-api-server.mjs\" \"cross-env VITE_BOM_SOURCE=api VITE_BOM_API_BASE_URL=http://127.0.0.1:3000 vite\""
```
to:
```json
"dev:api": "node server/index.mjs",
"dev:internal": "concurrently \"node server/index.mjs\" \"cross-env VITE_API_BASE_URL=http://127.0.0.1:3000 vite\""
```

- [ ] **Step 3: Verify server starts**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s http://localhost:3000/api/health
kill %1
```

Expected output:
```json
{"data":{"ok":true,"service":"rfq-api","ts":"..."},"error":null}
```

- [ ] **Step 4: Commit**

```bash
git add server/index.mjs package.json
git commit -m "feat: rewrite server entry as Express, wire all routes"
```

---

## Task 9: Frontend — api.js Fetch Wrapper

**Files:**
- Create: `src/services/api.js`

- [ ] **Step 1: Create src/services/api.js**

```js
const BASE = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

async function request(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  const res = await fetch(`${BASE}${path}`, opts);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    let msg = `API ${res.status}`;
    try { msg = JSON.parse(text)?.error || msg; } catch { /* noop */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  del: (path) => request('DELETE', path)
};
```

- [ ] **Step 2: Add VITE_API_BASE_URL to .env.local**

Open `.env.local` and add:
```
VITE_API_BASE_URL=http://127.0.0.1:3000
```

- [ ] **Step 3: Commit**

```bash
git add src/services/api.js .env.local
git commit -m "feat: add frontend api.js fetch wrapper"
```

---

## Task 10: Rewrite BOMService.js

**Files:**
- Rewrite: `src/services/BOMService.js`

- [ ] **Step 1: Rewrite src/services/BOMService.js**

```js
import { api } from './api.js';
import { getNextBomIds } from '../utils/bomIds.js';

const mapBom = (r = {}) => ({
  id: r.id,
  name: r.name,
  topPartNo: r.top_part_no || r.topPartNo || '',
  description: r.description || '',
  version: r.version,
  status: r.status || 'Prototype',
  items: Array.isArray(r.items) ? r.items : [],
  changeLog: r.change_log || r.changeLog || [],
  savedBy: r.saved_by || r.savedBy
});

const toBomRecord = (bom) => ({
  id: bom.id,
  name: bom.name,
  top_part_no: bom.topPartNo,
  description: bom.description,
  version: bom.version,
  status: bom.status || 'Prototype',
  items: bom.items,
  change_log: bom.changeLog || [],
  saved_by: bom.savedBy
});

export const BOMService = {
  async getCount() {
    const res = await api.get('/api/boms/count');
    return Number(res?.count || 0);
  },

  async getAll() {
    const res = await api.get('/api/boms');
    return (res?.data || []).map(mapBom);
  },

  async getById(id) {
    const res = await api.get(`/api/boms/${encodeURIComponent(id)}`);
    return res?.data ? mapBom(res.data) : null;
  },

  async save(bom) {
    const res = await api.post('/api/boms', toBomRecord(bom));
    return mapBom(res?.data || bom);
  },

  async delete(id) {
    await api.del(`/api/boms/${encodeURIComponent(id)}`);
  },

  async batchDelete(ids) {
    if (!ids?.length) return;
    await api.post('/api/boms/batch-delete', { ids });
  },

  async importMany(boms) {
    const res = await api.post('/api/boms/import', { boms: boms.map(toBomRecord) });
    return (res?.data || []).map(mapBom);
  },

  async nextId() {
    const all = await this.getAll();
    return getNextBomIds(all.map((b) => b.id), 1)[0];
  },

  async nextIds(count) {
    const all = await this.getAll();
    return getNextBomIds(all.map((b) => b.id), count);
  },

  async search(keyword) {
    if (!keyword) return this.getAll();
    const res = await api.get(`/api/boms?keyword=${encodeURIComponent(keyword)}`);
    return (res?.data || []).map(mapBom);
  },

  getSourceMode() {
    return { mode: 'api', usingApi: true };
  }
};
```

- [ ] **Step 2: Commit**

```bash
git add src/services/BOMService.js
git commit -m "feat: rewrite BOMService to use local Express API"
```

---

## Task 11: Rewrite StorageService.js (RFQs)

**Files:**
- Rewrite: `src/services/StorageService.js`

- [ ] **Step 1: Rewrite src/services/StorageService.js**

Keep the existing business logic (workflow status transitions, approval trails, close times) intact — only replace the persistence layer.

```js
import { api } from './api.js';
import { t } from '../i18n/translator.js';

const normalizeWorkflowStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

const isCloseStatus = (status) =>
  ['approved', 'rejected', 'closed'].includes(String(status || '').toLowerCase());

const canTransitionStatus = (fromStatus, toStatus, actor = {}) => {
  const from = normalizeWorkflowStatus(fromStatus);
  const to = normalizeWorkflowStatus(toStatus);
  const perms = actor.permissions || {};
  const isAdmin = String(actor.role || '').toLowerCase() === 'admin';
  if (from === to) return true;
  if (to === 'draft') return isAdmin;
  if (to === 'submitted_l1') return from === 'draft' && (isAdmin || !!perms.canApproveLevel1);
  if (to === 'submitted_l2') return from === 'submitted_l1' && (isAdmin || !!perms.canApproveLevel2);
  if (to === 'submitted_l3') return from === 'submitted_l2' && (isAdmin || !!perms.canApproveLevel3);
  if (to === 'approved') return from === 'submitted_l3' && (isAdmin || !!perms.canFinalizeApproval);
  if (to === 'rejected') {
    if (['approved', 'rejected', 'closed'].includes(from)) return false;
    return isAdmin || !!perms.canRejectRFQ;
  }
  return false;
};

const updateApprovalTrail = (trail = {}, fromStatus, toStatus, actor = {}) => {
  const now = new Date().toISOString();
  const to = normalizeWorkflowStatus(toStatus);
  const name = actor.name || actor.username || actor.email || 'Unknown';
  const next = { ...trail };
  if (to === 'submitted_l1') next.level1 = { approver: name, approvedAt: now };
  else if (to === 'submitted_l2') next.level2 = { approver: name, approvedAt: now };
  else if (to === 'submitted_l3') next.level3 = { approver: name, approvedAt: now };
  else if (to === 'approved') next.final = { approver: name, approvedAt: now, from: normalizeWorkflowStatus(fromStatus) };
  else if (to === 'rejected') next.rejected = { approver: name, rejectedAt: now, from: normalizeWorkflowStatus(fromStatus) };
  next.lastAction = { by: name, at: now, from: normalizeWorkflowStatus(fromStatus), to };
  return next;
};

export const buildExportHeaders = (lng = 'en') => [
  t('export.columns.id', {}, lng),
  t('export.columns.version', {}, lng),
  t('export.columns.bomPartNo', {}, lng),
  t('export.columns.bomDescription', {}, lng),
  t('export.columns.timestamp', {}, lng),
  t('export.columns.currency', {}, lng),
  t('export.columns.total', {}, lng),
  t('export.columns.status', {}, lng),
  t('export.columns.owner', {}, lng)
];

export const StorageService = {
  buildExportHeaders,

  getCount: async () => {
    const res = await api.get('/api/rfqs');
    return (res?.data || []).length;
  },

  getRFQs: async () => {
    const res = await api.get('/api/rfqs');
    return res?.data || [];
  },

  saveRFQ: async (rfq) => {
    await api.post('/api/rfqs', rfq);
  },

  deleteRFQ: async (id, version) => {
    await api.del(`/api/rfqs/${encodeURIComponent(id)}/${encodeURIComponent(version)}`);
  },

  updateRFQStatus: async (id, version, status, actor = {}) => {
    const rfqs = await StorageService.getRFQs();
    const current = rfqs.find((r) => r.id === id && r.version === version);
    const fromStatus = normalizeWorkflowStatus(current?.status || 'draft');
    const toStatus = normalizeWorkflowStatus(status);

    if (!canTransitionStatus(fromStatus, toStatus, actor)) {
      throw new Error(`Permission denied for status transition ${fromStatus} -> ${toStatus}`);
    }

    const trail = updateApprovalTrail(current?.approvalTrail || {}, fromStatus, toStatus, actor);
    const closeTime = isCloseStatus(toStatus) ? new Date().toISOString() : (current?.closeTime || null);

    await api.post('/api/rfqs', {
      ...current,
      status: toStatus,
      approvalTrail: trail,
      closeTime
    });
  },

  batchUpdateStatus: async (selections, status, actor = {}) => {
    for (const { id, version } of selections) {
      await StorageService.updateRFQStatus(id, version, status, actor);
    }
  },

  batchDelete: async (selections) => {
    await api.post('/api/rfqs/batch-delete', { selections });
  },

  getStatusCounts: async () => {
    const rfqs = await StorageService.getRFQs();
    const normalized = rfqs.map((r) => normalizeWorkflowStatus(r.status));
    return {
      total: rfqs.length,
      draft: normalized.filter((s) => s === 'draft').length,
      submitted_l1: normalized.filter((s) => s === 'submitted_l1').length,
      submitted_l2: normalized.filter((s) => s === 'submitted_l2').length,
      submitted_l3: normalized.filter((s) => s === 'submitted_l3').length,
      submitted: normalized.filter((s) => ['submitted_l1', 'submitted_l2', 'submitted_l3'].includes(s)).length,
      approved: normalized.filter((s) => s === 'approved').length,
      rejected: normalized.filter((s) => s === 'rejected').length
    };
  },

  getNextId: async () => {
    const rfqs = await StorageService.getRFQs();
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `RFQ-${todayStr}`;
    if (!rfqs.length) return `${prefix}-001`;
    const todayRfqs = rfqs.filter((r) => r.id.startsWith(prefix));
    if (!todayRfqs.length) return `${prefix}-001`;
    const maxNum = Math.max(...todayRfqs.map((r) => parseInt(r.id.split('-').pop()) || 0));
    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  },

  getAverageLeadTimeDays: async () => {
    const rfqs = await StorageService.getRFQs();
    const parse = (s) => { if (!s) return null; const t = new Date(s).getTime(); return isNaN(t) ? null : t; };
    const times = rfqs
      .filter((r) => isCloseStatus(r.status))
      .map((r) => {
        const open = parse(r.timestamp);
        const close = parse(r.closeTime);
        if (!open || !close || close < open) return null;
        return (close - open) / 86400000;
      })
      .filter((v) => v !== null);
    if (!times.length) return null;
    return Number((times.reduce((s, v) => s + v, 0) / times.length).toFixed(1));
  }
};
```

- [ ] **Step 2: Commit**

```bash
git add src/services/StorageService.js
git commit -m "feat: rewrite StorageService to use local Express API"
```

---

## Task 12: Rewrite MaterialService.js

**Files:**
- Rewrite: `src/services/MaterialService.js`

- [ ] **Step 1: Rewrite src/services/MaterialService.js**

Keep `parsePastedData`, `importBOM`, field mapping logic. Replace all storage with `api.js` calls.

```js
import { api } from './api.js';

export const MaterialService = {
  init: async () => {},

  getCount: async () => {
    const res = await api.get('/api/materials?pageSize=1');
    return res?.meta?.total || 0;
  },

  getMaterial: async (partNo) => {
    if (!partNo) return null;
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(partNo)}&pageSize=50`);
    return (res?.data || []).find((r) => r.partNo === partNo) || null;
  },

  findByMPN: async (mpn) => {
    if (!mpn) return null;
    const kw = String(mpn).toLowerCase();
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(mpn)}&pageSize=50`);
    return (res?.data || []).find((r) => String(r.mpn || '').toLowerCase() === kw) || null;
  },

  findByATJ: async (atjPartNo) => {
    if (!atjPartNo) return null;
    const kw = String(atjPartNo).toLowerCase();
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(atjPartNo)}&pageSize=50`);
    return (res?.data || []).find((r) =>
      String(r.partNo || '').toLowerCase() === kw ||
      String(r.atjPartNo || '').toLowerCase() === kw
    ) || null;
  },

  findSmart: async (mpn, atjPartNo) => {
    if (mpn) {
      const r = await MaterialService.findByMPN(mpn);
      if (r) return r;
    }
    if (atjPartNo) {
      const r = await MaterialService.findByATJ(atjPartNo);
      if (r) return r;
    }
    return MaterialService.getMaterial(mpn || atjPartNo);
  },

  search: async (term, page = 1, pageSize = 50, sortBy = 'date-desc') => {
    const params = new URLSearchParams({ page, pageSize });
    if (term?.trim()) params.set('keyword', term.trim());
    const res = await api.get(`/api/materials?${params}`);
    return {
      items: res?.data || [],
      total: res?.meta?.total || 0,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil((res?.meta?.total || 0) / pageSize))
    };
  },

  getPage: async (page = 1, pageSize = 50, sortBy = 'date-desc') =>
    MaterialService.search('', page, pageSize, sortBy),

  searchAutocomplete: async (term, limit = 5) => {
    if (!term || term.length < 2) return [];
    const res = await api.get(`/api/materials?keyword=${encodeURIComponent(term)}&pageSize=${limit}`);
    return res?.data || [];
  },

  getAll: async () => {
    const res = await api.get('/api/materials?pageSize=500');
    return res?.data || [];
  },

  saveMaterial: async (material, _changedBy = 'System') => {
    await api.post('/api/materials', { ...material, updatedAt: new Date().toISOString() });
    return { success: true, storage: 'local' };
  },

  deleteMaterial: async (partNo) => {
    await api.del(`/api/materials/${encodeURIComponent(partNo)}`);
  },

  deleteBatch: async (partNos) => {
    if (!partNos?.length) return 0;
    const res = await api.post('/api/materials/batch-delete', { partNos });
    return res?.meta?.deletedCount || 0;
  },

  clearAll: async () => {
    await api.post('/api/materials/clear', {});
    return true;
  },

  // Returns { toAdd, toUpdate, conflicts } without saving
  previewMerge: async (items) => {
    const res = await api.post('/api/materials/preview-merge', { items });
    return res?.data || { toAdd: [], toUpdate: [], conflicts: [] };
  },

  // Commit resolved items (conflicts resolved by caller)
  importMaterials: async (items, _changedBy = 'System', onProgress = null) => {
    const CHUNK = 500;
    let added = 0;
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      await api.post('/api/materials/import', { items: chunk });
      added += chunk.length;
      if (onProgress) {
        onProgress({ processed: Math.min(i + CHUNK, items.length), total: items.length, added, updated: 0, skipped: 0 });
      }
    }
    return { added, updated: 0, skipped: 0, errors: [], syncWarnings: [] };
  },

  importBOM: async (bomRows, masterRows, changedBy = 'System', onProgress = null) => {
    const masterMap = {};
    (masterRows || []).forEach((row) => {
      const key = row.mpn || row.atjPartNo || row.partNo;
      if (key) masterMap[key.trim().toLowerCase()] = row;
    });
    const enriched = bomRows.map((bom) => {
      const mpnKey = bom.mpn ? bom.mpn.trim().toLowerCase() : '';
      const atjKey = bom.atjPartNo ? bom.atjPartNo.trim().toLowerCase() : '';
      const master = masterMap[mpnKey] || masterMap[atjKey] || {};
      return {
        partNo: bom.atjPartNo || bom.partNo || bom.mpn || '',
        mpn: bom.mpn || master.mpn || '',
        atjPartNo: bom.atjPartNo || master.atjPartNo || '',
        description: bom.description || master.description || '',
        currentPrice: Number(bom.currentPrice || master.currentPrice) || 0,
        currency: bom.currency || master.currency || 'USD',
        unit: bom.unit || master.unit || 'pcs',
        category: bom.category || master.category || 'General',
        vendor: master.vendor || bom.vendor || ''
      };
    }).filter((i) => i.partNo);
    return MaterialService.importMaterials(enriched, changedBy, onProgress);
  },

  parsePastedData: (text) => {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return [];
    const headers = lines[0].split('\t').map((h) => h.trim());
    const normalize = (h) => h.toLowerCase().replace(/[\s\-_\/]/g, '');
    const colMap = {};
    headers.forEach((h, i) => {
      const n = normalize(h);
      if (['mpn', '廠商料號', 'manufacturerpartnumber', 'mfgpn', 'mfrpn', '製品atj品番'].includes(n)) colMap.mpn = i;
      else if (['atjpartno', 'atjpn', 'atj料號', '構成品atj品番', '構成品atj料號', '親品目atj品番'].includes(n)) colMap.atjPartNo = i;
      else if (['品目内容', '品目內容', '品名', 'description', 'desc', '構成品品目内容', '製品品目内容', '親品目内容'].includes(n)) colMap.description = i;
      else if (['partnumber', 'partno', 'pn', '料號'].includes(n)) colMap.partNo = i;
      else if (['unitprice', 'price', '單價', '単価', '价格', '価格', '價格', '価額', '金額', '金额', 'currentprice', 'amount'].includes(n)) colMap.currentPrice = i;
      else if (['currency', '幣別', '通貨', '貨幣', '货币', 'ccy'].includes(n)) colMap.currency = i;
      else if (['unit', '單位'].includes(n)) colMap.unit = i;
      else if (['category', '分類', '類別'].includes(n)) colMap.category = i;
      else if (['vendor', '廠商', 'supplier'].includes(n)) colMap.vendor = i;
    });
    const items = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split('\t');
      if (cols.length < 2) continue;
      const get = (k) => colMap[k] !== undefined ? (cols[colMap[k]] || '').trim() : '';
      items.push({
        mpn: get('mpn'), atjPartNo: get('atjPartNo'), description: get('description'),
        partNo: get('partNo') || get('atjPartNo') || get('mpn'),
        currentPrice: Number(get('currentPrice')) || 0,
        unit: get('unit') || 'pcs', category: get('category') || 'General',
        vendor: get('vendor'), currency: get('currency') || 'JPY'
      });
    }
    return items;
  }
};
```

- [ ] **Step 2: Commit**

```bash
git add src/services/MaterialService.js
git commit -m "feat: rewrite MaterialService to use local Express API"
```

---

## Task 13: Rewrite UserService, RoleService, AuditService, DatabaseOpsService

**Files:**
- Rewrite: `src/services/UserService.js`
- Rewrite: `src/services/RoleService.js`
- Rewrite: `src/services/AuditService.js`
- Rewrite: `src/services/DatabaseOpsService.js`

- [ ] **Step 1: Rewrite src/services/UserService.js**

```js
import { api } from './api.js';

const safeBToA = (str) => {
  try { return btoa(unescape(encodeURIComponent(str))); } catch { return btoa(str); }
};

export const UserService = {
  getUsers: async () => {
    const res = await api.get('/api/users');
    return (res?.data || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  authenticate: async (username, password) => {
    const users = await UserService.getUsers();
    const clean = String(username || '').trim().toLowerCase();
    const encoded = safeBToA(String(password || '').trim());
    return users.find((u) => String(u.username || '').trim().toLowerCase() === clean && u.password === encoded) || null;
  },

  addUser: async (user) => {
    const users = await UserService.getUsers();
    const clean = String(user.username || '').trim();
    if (users.some((u) => String(u.username || '').toLowerCase() === clean.toLowerCase())) {
      return { success: false, message: 'Username already exists' };
    }
    const newUser = {
      id: `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: user.name || '',
      username: clean,
      email: String(user.email || '').trim(),
      password: safeBToA(String(user.password || '').trim()),
      role: user.role || 'user',
      created_at: new Date().toISOString()
    };
    await api.post('/api/users', newUser);
    return { success: true, user: newUser };
  },

  updateUser: async (id, updates) => {
    const users = await UserService.getUsers();
    const existing = users.find((u) => u.id === id);
    if (!existing) return { success: false, message: 'User not found' };
    const cleanUsername = updates.username ? String(updates.username).trim() : existing.username;
    if (users.some((u) => u.id !== id && String(u.username || '').toLowerCase() === cleanUsername.toLowerCase())) {
      return { success: false, message: 'Username already exists' };
    }
    const updated = {
      ...existing,
      ...updates,
      username: cleanUsername,
      email: updates.email !== undefined ? String(updates.email || '').trim() : existing.email,
      password: updates.password ? safeBToA(String(updates.password).trim()) : existing.password
    };
    await api.post('/api/users', updated);
    return { success: true, user: updated };
  },

  deleteUser: async (id) => {
    await api.del(`/api/users/${encodeURIComponent(id)}`);
    return { success: true };
  }
};
```

- [ ] **Step 2: Rewrite src/services/RoleService.js**

```js
import { api } from './api.js';

const DEFAULT_ROLES = [
  { id: 'admin', name: 'Admin', permissions: { canEditRFQ: true, canDeleteRFQ: true, canManageUsers: true, canManageRoles: true, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: true, canApproveLevel3: true, canFinalizeApproval: true, canRejectRFQ: true } },
  { id: 'viewer', name: 'Viewer', permissions: { canEditRFQ: false, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: false, canViewMaterials: true, canEditMaterials: false, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: false, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } }
];

export const RoleService = {
  getRoles: async () => {
    try {
      const res = await api.get('/api/roles');
      return res?.data?.length ? res.data : DEFAULT_ROLES;
    } catch {
      return DEFAULT_ROLES;
    }
  },

  saveRoles: async (roles) => {
    try {
      for (const role of roles) await api.post('/api/roles', role);
      return { success: true };
    } catch (e) {
      return { success: false, message: e.message };
    }
  },

  getRolePermissions: async (roleId) => {
    const fallback = DEFAULT_ROLES.find((r) => r.id === 'viewer')?.permissions || {};
    if (!roleId) return fallback;
    const roles = await RoleService.getRoles();
    const role = roles.find((r) => r.id === roleId);
    const def = DEFAULT_ROLES.find((r) => r.id === roleId) || DEFAULT_ROLES.find((r) => r.id === 'viewer');
    return { ...(def?.permissions || {}), ...(role?.permissions || {}) };
  }
};
```

- [ ] **Step 3: Rewrite src/services/AuditService.js**

```js
import { api } from './api.js';

export const AuditService = {
  getCount: async () => {
    const res = await api.get('/api/audit');
    return (res?.data || []).length;
  },

  getLogs: async (filter = {}) => {
    const params = new URLSearchParams();
    if (filter.user) params.set('user', filter.user);
    if (filter.action && filter.action !== 'All') params.set('action', filter.action);
    if (filter.dateFrom) params.set('dateFrom', filter.dateFrom);
    if (filter.dateTo) params.set('dateTo', filter.dateTo);
    const res = await api.get(`/api/audit?${params}`);
    return (res?.data || []).map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      user: log.user_name,
      action: log.action,
      target: log.target,
      details: log.details
    }));
  },

  logAction: async (userName, action, target, details = '') => {
    await api.post('/api/audit', {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      user_name: userName || 'System',
      action,
      target,
      details
    });
  },

  logBackupSnapshotCreated: async (userName, snapshotId) => {
    await AuditService.logAction(userName, 'BACKUP_CREATE', 'database', snapshotId);
  }
};
```

- [ ] **Step 4: Rewrite src/services/DatabaseOpsService.js**

```js
import { api } from './api.js';
import { AuditService } from './AuditService.js';
import { BOMService } from './BOMService.js';
import { StorageService } from './StorageService.js';
import { MaterialService } from './MaterialService.js';

export const DatabaseOpsService = {
  async getHealth() {
    const startedAt = Date.now();
    try {
      const res = await api.get('/api/health');
      return {
        healthy: !!res?.data?.ok,
        latencyMs: Date.now() - startedAt,
        lastCheckedAt: new Date().toISOString(),
        lastError: null
      };
    } catch (e) {
      return {
        healthy: false,
        latencyMs: Date.now() - startedAt,
        lastCheckedAt: new Date().toISOString(),
        lastError: e.message
      };
    }
  },

  async getTableStats() {
    const [rfqCount, matCount, bomCount, auditCount] = await Promise.allSettled([
      StorageService.getCount(),
      MaterialService.getCount(),
      BOMService.getCount(),
      AuditService.getCount()
    ]);
    return [
      { table: 'rfqs', count: rfqCount.value || 0, status: rfqCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'materials', count: matCount.value || 0, status: matCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'boms', count: bomCount.value || 0, status: bomCount.status === 'fulfilled' ? 'ok' : 'error' },
      { table: 'audit_logs', count: auditCount.value || 0, status: auditCount.status === 'fulfilled' ? 'ok' : 'error' }
    ];
  },

  getLastBackupSnapshot() {
    return null; // Now retrieved from server
  },

  async getBackupStatus() {
    const res = await api.get('/api/backup/status');
    return res?.data || null;
  },

  async createBackupSnapshot(operator = 'System') {
    const res = await api.post('/api/backup/trigger', {});
    const snapshot = { id: `backup-${Date.now()}`, ...res?.data };
    await AuditService.logBackupSnapshotCreated(operator, snapshot.id);
    return snapshot;
  }
};
```

- [ ] **Step 5: Commit**

```bash
git add src/services/UserService.js src/services/RoleService.js src/services/AuditService.js src/services/DatabaseOpsService.js
git commit -m "feat: rewrite User/Role/Audit/DatabaseOps services to use local API"
```

---

## Task 14: Smart Merge Conflict Modal

**Files:**
- Create: `src/components/MergeConflictModal.jsx`
- Modify: `src/pages/Materials.jsx` (wire preview before import)
- Modify: `src/pages/BOMManagement.jsx` (wire preview before BOM import)

- [ ] **Step 1: Create src/components/MergeConflictModal.jsx**

```jsx
import { useState } from 'react';

// conflicts: [{ partNo, current, incoming, changedFields }]
// onConfirm(resolvedItems): called with array of items to save (user picks current or incoming per conflict)
// onCancel(): close without saving

export default function MergeConflictModal({ conflicts = [], toAdd = [], toUpdate = [], onConfirm, onCancel }) {
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(conflicts.map((c) => [c.partNo, 'incoming']))
  );

  const pick = (partNo, side) => setChoices((prev) => ({ ...prev, [partNo]: side }));

  const handleConfirm = () => {
    const resolved = [
      ...toAdd,
      ...toUpdate,
      ...conflicts.map((c) => choices[c.partNo] === 'incoming' ? c.incoming : c.current)
    ];
    onConfirm(resolved);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#fff', borderRadius: 8, padding: 24, maxWidth: 820, width: '100%', maxHeight: '80vh', overflow: 'auto' }}>
        <h2 style={{ marginTop: 0 }}>資料衝突確認</h2>
        <p style={{ color: '#666', marginBottom: 16 }}>
          新增 <strong>{toAdd.length}</strong> 筆 ／ 無衝突更新 <strong>{toUpdate.length}</strong> 筆 ／
          衝突需確認 <strong>{conflicts.length}</strong> 筆
        </p>

        {conflicts.map((c) => (
          <div key={c.partNo} style={{ border: '1px solid #e0e0e0', borderRadius: 6, marginBottom: 12, overflow: 'hidden' }}>
            <div style={{ background: '#f5f5f5', padding: '8px 12px', fontWeight: 600, fontSize: 13 }}>
              {c.partNo}
              <span style={{ marginLeft: 8, color: '#888', fontWeight: 400 }}>衝突欄位：{c.changedFields.join(', ')}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 0 }}>
              {(['current', 'incoming']).map((side) => {
                const item = c[side];
                const selected = choices[c.partNo] === side;
                return (
                  <div
                    key={side}
                    onClick={() => pick(c.partNo, side)}
                    style={{
                      padding: 12, cursor: 'pointer',
                      background: selected ? '#e8f5e9' : '#fafafa',
                      borderLeft: side === 'incoming' ? '1px solid #e0e0e0' : 'none',
                      outline: selected ? '2px solid #4caf50' : 'none'
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12, color: '#666', marginBottom: 6 }}>
                      {side === 'current' ? '現有資料' : '匯入資料'} {selected ? '✓' : ''}
                    </div>
                    {c.changedFields.map((f) => (
                      <div key={f} style={{ fontSize: 12, marginBottom: 2 }}>
                        <span style={{ color: '#888' }}>{f}：</span>
                        <span style={{ fontWeight: selected ? 600 : 400 }}>{String(item[f] ?? '—')}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button onClick={onCancel} style={{ padding: '8px 16px', borderRadius: 4, border: '1px solid #ccc', cursor: 'pointer', background: '#fff' }}>
            取消
          </button>
          <button onClick={handleConfirm} style={{ padding: '8px 16px', borderRadius: 4, border: 'none', background: '#1976d2', color: '#fff', cursor: 'pointer' }}>
            確認並匯入
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Wire smart merge into Materials.jsx**

Find the import handler in `src/pages/Materials.jsx` (where `MaterialService.importMaterials` is called). Wrap it with preview-merge:

```jsx
// At top of Materials.jsx, add:
import MergeConflictModal from '../components/MergeConflictModal.jsx';

// Add state:
const [mergePreview, setMergePreview] = useState(null); // null | { toAdd, toUpdate, conflicts, pendingItems }

// Replace direct importMaterials call with:
const handleImport = async (items) => {
  const preview = await MaterialService.previewMerge(items);
  if (preview.conflicts.length > 0) {
    setMergePreview({ ...preview, pendingItems: items });
  } else {
    // No conflicts — import directly
    await MaterialService.importMaterials([...preview.toAdd, ...preview.toUpdate]);
    // refresh list
  }
};

const handleMergeConfirm = async (resolvedItems) => {
  setMergePreview(null);
  await MaterialService.importMaterials(resolvedItems);
  // refresh list
};

// In JSX, add:
{mergePreview && (
  <MergeConflictModal
    conflicts={mergePreview.conflicts}
    toAdd={mergePreview.toAdd}
    toUpdate={mergePreview.toUpdate}
    onConfirm={handleMergeConfirm}
    onCancel={() => setMergePreview(null)}
  />
)}
```

- [ ] **Step 3: Wire smart merge into BOMManagement.jsx**

Find where BOM import happens in `src/pages/BOMManagement.jsx`. BOMs use id as unique key — apply the same pattern using `/api/boms` upsert (BOMs don't have a separate preview-merge endpoint; conflicts are auto-merged by last-write-wins on the server). No modal needed for BOMs — their conflict resolution is simpler (same id = update).

Verify BOM import calls `BOMService.importMany(boms)` and confirm it works end-to-end.

- [ ] **Step 4: Commit**

```bash
git add src/components/MergeConflictModal.jsx src/pages/Materials.jsx src/pages/BOMManagement.jsx
git commit -m "feat: add MergeConflictModal and wire smart merge into Materials import"
```

---

## Task 15: Integration Test + Performance Verification

**Files:**
- None (manual verification)

- [ ] **Step 1: Start the server**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npm run dev:internal
```

Expected: server starts on port 3000, Vite on 5174.

- [ ] **Step 2: Test API endpoints**

```bash
# Health
curl -s http://localhost:3000/api/health | python3 -m json.tool

# BOM list (empty initially)
curl -s http://localhost:3000/api/boms | python3 -m json.tool

# Create a BOM
curl -s -X POST http://localhost:3000/api/boms \
  -H "Content-Type: application/json" \
  -d '{"id":"BOM-TEST-001","top_part_no":"TEST-001","name":"Test BOM","version":"V1","status":"Prototype","items":[],"change_log":[],"saved_by":"test"}' | python3 -m json.tool

# Verify it was saved
curl -s http://localhost:3000/api/boms/BOM-TEST-001 | python3 -m json.tool

# Users (should return default admin)
curl -s http://localhost:3000/api/users | python3 -m json.tool

# Backup status
curl -s http://localhost:3000/api/backup/status | python3 -m json.tool
```

Each should return `{"data": ..., "error": null}`.

- [ ] **Step 3: Test performance (response < 0.5s)**

```bash
# Measure API response time
time curl -s http://localhost:3000/api/boms > /dev/null
time curl -s http://localhost:3000/api/materials > /dev/null
```

Expected: each under 500ms (typically <50ms for local JSON).

- [ ] **Step 4: Test batch BOM import**

```bash
curl -s -X POST http://localhost:3000/api/boms/import \
  -H "Content-Type: application/json" \
  -d '{"boms":[{"id":"BOM-A","top_part_no":"A-001","name":"BOM A","version":"V1","status":"Prototype","items":[],"change_log":[],"saved_by":"test"},{"id":"BOM-B","top_part_no":"B-001","name":"BOM B","version":"V1","status":"Prototype","items":[],"change_log":[],"saved_by":"test"}]}' | python3 -m json.tool
```

Expected: `"importedCount": 2`

- [ ] **Step 5: Test smart merge preview**

```bash
# Seed a material
curl -s -X POST http://localhost:3000/api/materials \
  -H "Content-Type: application/json" \
  -d '{"partNo":"M-001","mpn":"ABC123","description":"Resistor 10K","currentPrice":0.05,"currency":"USD","vendor":"Mouser","category":"Passive"}' | python3 -m json.tool

# Preview merge with conflicting data
curl -s -X POST http://localhost:3000/api/materials/preview-merge \
  -H "Content-Type: application/json" \
  -d '{"items":[{"partNo":"M-001","mpn":"ABC123","description":"Resistor 10K","currentPrice":0.08,"currency":"USD","vendor":"Digi-Key","category":"Passive"},{"partNo":"M-002","mpn":"XYZ456","description":"Capacitor 100nF","currentPrice":0.02,"currency":"USD","vendor":"Mouser","category":"Passive"}]}' | python3 -m json.tool
```

Expected: `conflicts` has 1 item (M-001 with `currentPrice` and `vendor` changed), `toAdd` has M-002.

- [ ] **Step 6: Verify backup**

```bash
ls "data/backups/"
```

Expected: one folder named `YYYY-MM-DD-startup` containing `.json` files.

- [ ] **Step 7: Clean up test data**

```bash
curl -s -X DELETE http://localhost:3000/api/boms/BOM-TEST-001
curl -s -X DELETE http://localhost:3000/api/boms/BOM-A
curl -s -X DELETE http://localhost:3000/api/boms/BOM-B
curl -s -X DELETE "http://localhost:3000/api/materials/M-001"
curl -s -X DELETE "http://localhost:3000/api/materials/M-002"
```

- [ ] **Step 8: Final commit**

```bash
git add -A
git commit -m "feat: complete local server migration - all data on disk, smart merge, backup"
```

---

## Spec Coverage Checklist

| Requirement | Task |
|---|---|
| Express server with routes | Tasks 4–8 |
| JsonStore atomic disk writes | Task 2 |
| Backup: startup + scheduled + manual | Task 3, 8 |
| BACKUP_ENABLED toggle | Task 2 (config), Task 3 |
| Frontend → HTTP API (no Supabase) | Tasks 9–13 |
| BOM batch upload | Task 4 (`/api/boms/import`), Task 10 |
| Material batch upload | Task 6 (`/api/materials/import`), Task 12 |
| Smart merge preview + conflict modal | Task 6 (server), Task 14 (UI) |
| User confirms conflicts before save | Task 14 (`MergeConflictModal`) |
| UI response < 0.5s | Task 15 (verified) |
| Data loading non-interrupting | Chunked import (Tasks 6, 12) |
| Users + Roles seeded on first run | Tasks 7, 13 |
| Audit log persisted to disk | Tasks 7, 13 |
| Single URL change for multi-user migration | `VITE_API_BASE_URL` (Task 9) |
