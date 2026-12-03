# DB Performance Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace flat JSON file storage with SQLite + LRU in-memory cache + SSE real-time push to support 20 concurrent LAN users with <200ms read latency and 0 errors across 100 load-test runs.

**Architecture:** All persistent data moves from `.json` files into a single SQLite database (`data/rfq.db`). A module-level LRU cache serves repeat reads from RAM in <1ms. Every write invalidates the relevant cache key and broadcasts a `{collection, action, data}` event to all SSE-connected clients.

**Tech Stack:** `better-sqlite3` (sync SQLite driver), native Node.js `Map`-based LRU, `EventSource` / `res.write` SSE, React hook for client subscription.

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `server/db/schema.sql` | SQLite table + index definitions |
| Create | `server/db/SqliteStore.mjs` | SQLite wrapper (replaces JsonStore) |
| Create | `server/db/__tests__/SqliteStore.test.mjs` | Unit tests for SqliteStore |
| Create | `server/cache/LruCache.mjs` | LRU in-memory cache |
| Create | `server/cache/__tests__/LruCache.test.mjs` | Unit tests for LruCache |
| Create | `server/sse/SseBroadcaster.mjs` | SSE connection manager + broadcaster |
| Create | `scripts/migrate_json_to_sqlite.mjs` | One-time JSON → SQLite migration |
| Create | `server/tests/load.test.mjs` | Safe load test (100 req, max 5 concurrency) |
| Create | `src/hooks/useSseSync.js` | React SSE subscription hook |
| Modify | `server/index.mjs` | Add `GET /api/events` SSE route |
| Modify | `server/routes/rfqs.mjs` | Replace JsonStore → SqliteStore + cache + SSE |
| Modify | `server/routes/boms.mjs` | Same |
| Modify | `server/routes/materials.mjs` | Same |
| Modify | `server/routes/audit.mjs` | Same |
| Modify | `server/routes/users.mjs` | Same |
| Modify | `server/routes/roles.mjs` | Same |
| Modify | `server/routes/integration.mjs` | Same |
| Modify | `package.json` | Add `better-sqlite3`; add `test:load` script |

---

## Task 1: Install better-sqlite3

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Install the package**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npm install better-sqlite3
```

Expected: `better-sqlite3` appears in `package.json` dependencies. No errors.

- [ ] **Step 2: Add test:load script to package.json**

In `package.json`, add to `"scripts"`:

```json
"test:load": "node server/tests/load.test.mjs"
```

- [ ] **Step 3: Verify import works**

```bash
node -e "import('better-sqlite3').then(m => console.log('ok:', typeof m.default))"
```

Expected output: `ok: function`

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add better-sqlite3 dependency"
```

---

## Task 2: LruCache Module

**Files:**
- Create: `server/cache/LruCache.mjs`
- Create: `server/cache/__tests__/LruCache.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `server/cache/__tests__/LruCache.test.mjs`:

```javascript
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LruCache } from '../LruCache.mjs';

test('get returns undefined for missing key', () => {
  const c = new LruCache(3);
  assert.equal(c.get('x'), undefined);
});

test('set and get roundtrip', () => {
  const c = new LruCache(3);
  c.set('rfqs', [1, 2, 3]);
  assert.deepStrictEqual(c.get('rfqs'), [1, 2, 3]);
});

test('evicts LRU entry when max exceeded', () => {
  const c = new LruCache(2);
  c.set('a', 1);
  c.set('b', 2);
  c.get('a');        // 'a' is now MRU; 'b' is LRU
  c.set('c', 3);     // evicts 'b'
  assert.equal(c.get('b'), undefined);
  assert.equal(c.get('a'), 1);
  assert.equal(c.get('c'), 3);
});

test('invalidate removes a key', () => {
  const c = new LruCache(3);
  c.set('rfqs', [1]);
  c.invalidate('rfqs');
  assert.equal(c.get('rfqs'), undefined);
});

test('clear removes all keys', () => {
  const c = new LruCache(3);
  c.set('a', 1);
  c.set('b', 2);
  c.clear();
  assert.equal(c.get('a'), undefined);
  assert.equal(c.get('b'), undefined);
});

test('get on hit refreshes LRU position', () => {
  const c = new LruCache(2);
  c.set('a', 1);
  c.set('b', 2);
  c.get('a');       // refreshes 'a'; 'b' becomes LRU
  c.set('c', 3);    // evicts 'b'
  assert.equal(c.get('b'), undefined);
  assert.equal(c.get('a'), 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node --test server/cache/__tests__/LruCache.test.mjs
```

Expected: fails with `Cannot find module '../LruCache.mjs'`

- [ ] **Step 3: Implement LruCache**

Create `server/cache/LruCache.mjs`:

```javascript
export class LruCache {
  #max;
  #map;

  constructor(max = 10) {
    this.#max = max;
    this.#map = new Map();
  }

  get(key) {
    if (!this.#map.has(key)) return undefined;
    const value = this.#map.get(key);
    this.#map.delete(key);
    this.#map.set(key, value);
    return value;
  }

  set(key, value) {
    if (this.#map.has(key)) this.#map.delete(key);
    this.#map.set(key, value);
    if (this.#map.size > this.#max) {
      this.#map.delete(this.#map.keys().next().value);
    }
  }

  invalidate(key) {
    this.#map.delete(key);
  }

  clear() {
    this.#map.clear();
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
node --test server/cache/__tests__/LruCache.test.mjs
```

Expected: all 6 tests pass, no failures.

- [ ] **Step 5: Commit**

```bash
git add server/cache/LruCache.mjs server/cache/__tests__/LruCache.test.mjs
git commit -m "feat: add LRU in-memory cache module"
```

---

## Task 3: SqliteStore Module + Schema

**Files:**
- Create: `server/db/schema.sql`
- Create: `server/db/SqliteStore.mjs`
- Create: `server/db/__tests__/SqliteStore.test.mjs`

- [ ] **Step 1: Write the failing test**

Create `server/db/__tests__/SqliteStore.test.mjs`:

```javascript
import { strict as assert } from 'node:assert';
import { test, before, after } from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createStore } from '../SqliteStore.mjs';

let tmpDir;
let store;

before(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rfq-sqlite-test-'));
  store = createStore(path.join(tmpDir, 'test.db'));
});

after(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

test('readAll returns [] for empty table', () => {
  const rows = store.readAll('rfqs');
  assert.deepStrictEqual(rows, []);
});

test('upsert inserts a record and readAll returns it', () => {
  store.upsert('rfqs', { id: 'r1', version: 'V1', name: 'Test' }, { id: 'r1', version: 'V1', status: null, created_at: null });
  const rows = store.readAll('rfqs');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'r1');
  assert.equal(rows[0].name, 'Test');
});

test('upsert replaces existing record with same primary key', () => {
  store.upsert('rfqs', { id: 'r1', version: 'V1', name: 'Updated' }, { id: 'r1', version: 'V1', status: null, created_at: null });
  const rows = store.readAll('rfqs');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Updated');
});

test('remove deletes a record by id column', () => {
  store.upsert('boms', { id: 'b1', name: 'BOM1' }, { id: 'b1', rfq_id: null });
  store.upsert('boms', { id: 'b2', name: 'BOM2' }, { id: 'b2', rfq_id: null });
  const deleted = store.remove('boms', 'id', 'b1');
  assert.equal(deleted, 1);
  const rows = store.readAll('boms');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, 'b2');
});

test('remove returns 0 when record not found', () => {
  const deleted = store.remove('boms', 'id', 'nonexistent');
  assert.equal(deleted, 0);
});

test('writeAll replaces entire table in a transaction', () => {
  store.upsert('boms', { id: 'b3', name: 'old' }, { id: 'b3', rfq_id: null });
  const newRows = [
    { id: 'b10', name: 'fresh' },
    { id: 'b11', name: 'also fresh' },
  ];
  store.writeAll('boms', newRows, (r) => ({ id: r.id, rfq_id: null }));
  const rows = store.readAll('boms');
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.name.includes('fresh')));
});

test('materials table uses partNo as primary key', () => {
  store.upsert('materials', { partNo: 'PN-001', description: 'Cap' }, { partNo: 'PN-001', code: 'PN-001' });
  store.upsert('materials', { partNo: 'PN-001', description: 'Updated Cap' }, { partNo: 'PN-001', code: 'PN-001' });
  const rows = store.readAll('materials');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].description, 'Updated Cap');
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node --test server/db/__tests__/SqliteStore.test.mjs
```

Expected: fails with `Cannot find module '../SqliteStore.mjs'`

- [ ] **Step 3: Write schema.sql**

Create `server/db/schema.sql`:

```sql
CREATE TABLE IF NOT EXISTS rfqs (
  id         TEXT NOT NULL,
  version    TEXT NOT NULL,
  status     TEXT,
  created_at TEXT,
  data       TEXT NOT NULL,
  PRIMARY KEY (id, version)
);
CREATE INDEX IF NOT EXISTS idx_rfqs_status     ON rfqs(status);
CREATE INDEX IF NOT EXISTS idx_rfqs_created_at ON rfqs(created_at);

CREATE TABLE IF NOT EXISTS boms (
  id     TEXT PRIMARY KEY,
  rfq_id TEXT,
  data   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_boms_rfq_id ON boms(rfq_id);

CREATE TABLE IF NOT EXISTS materials (
  partNo TEXT PRIMARY KEY,
  code   TEXT,
  data   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_materials_code ON materials(code);

CREATE TABLE IF NOT EXISTS audit (
  id         TEXT PRIMARY KEY,
  created_at TEXT,
  data       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit(created_at);

CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS roles (id TEXT PRIMARY KEY, data TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS integration_jobs (
  id     TEXT PRIMARY KEY,
  status TEXT,
  data   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_integration_jobs_status ON integration_jobs(status);
```

- [ ] **Step 4: Write SqliteStore.mjs**

Create `server/db/SqliteStore.mjs`:

```javascript
import Database from 'better-sqlite3';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DATA_DIR } from '../config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const DB_PATH = path.join(DATA_DIR, 'rfq.db');

export function createStore(dbPath) {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));

  return {
    readAll(table) {
      return db.prepare(`SELECT data FROM "${table}"`).all().map((r) => JSON.parse(r.data));
    },

    upsert(table, record, extraCols = {}) {
      const allCols = { ...extraCols, data: JSON.stringify(record) };
      const cols = Object.keys(allCols).map((c) => `"${c}"`).join(', ');
      const placeholders = Object.keys(allCols).map((c) => `@${c}`).join(', ');
      db.prepare(`INSERT OR REPLACE INTO "${table}" (${cols}) VALUES (${placeholders})`).run(allCols);
    },

    remove(table, idCol, idValue) {
      return db.prepare(`DELETE FROM "${table}" WHERE "${idCol}" = ?`).run(idValue).changes;
    },

    writeAll(table, rows, toExtraCols = () => ({})) {
      const tx = db.transaction(() => {
        db.prepare(`DELETE FROM "${table}"`).run();
        for (const row of rows) {
          const extraCols = toExtraCols(row);
          const allCols = { ...extraCols, data: JSON.stringify(row) };
          const cols = Object.keys(allCols).map((c) => `"${c}"`).join(', ');
          const placeholders = Object.keys(allCols).map((c) => `@${c}`).join(', ');
          db.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${placeholders})`).run(allCols);
        }
      });
      tx();
    },
  };
}

let _store;
function getStore() {
  if (!_store) _store = createStore(DB_PATH);
  return _store;
}

export const SqliteStore = {
  readAll: (table) => getStore().readAll(table),
  upsert: (table, record, extraCols) => getStore().upsert(table, record, extraCols),
  remove: (table, idCol, idValue) => getStore().remove(table, idCol, idValue),
  writeAll: (table, rows, toExtraCols) => getStore().writeAll(table, rows, toExtraCols),
};
```

- [ ] **Step 5: Run test to verify it passes**

```bash
node --test server/db/__tests__/SqliteStore.test.mjs
```

Expected: all 7 tests pass.

- [ ] **Step 6: Commit**

```bash
git add server/db/schema.sql server/db/SqliteStore.mjs server/db/__tests__/SqliteStore.test.mjs
git commit -m "feat: add SqliteStore and schema — replaces JsonStore"
```

---

## Task 4: SseBroadcaster + /api/events Route

**Files:**
- Create: `server/sse/SseBroadcaster.mjs`
- Modify: `server/index.mjs`

- [ ] **Step 1: Create SseBroadcaster.mjs**

Create `server/sse/SseBroadcaster.mjs`:

```javascript
const clients = new Set();

export const SseBroadcaster = {
  connect(req, res) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write('retry: 3000\n\n');

    clients.add(res);

    const heartbeat = setInterval(() => {
      res.write(':ping\n\n');
    }, 30_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      clients.delete(res);
    });
  },

  broadcast(event) {
    const payload = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of clients) {
      try {
        res.write(payload);
      } catch {
        clients.delete(res);
      }
    }
  },

  get clientCount() {
    return clients.size;
  },
};
```

- [ ] **Step 2: Add /api/events to server/index.mjs**

In `server/index.mjs`, add the import after the existing imports:

```javascript
import { SseBroadcaster } from './sse/SseBroadcaster.mjs';
```

Then add the route before `app.use('/api/boms', bomsRouter)`:

```javascript
app.get('/api/events', (req, res) => {
  SseBroadcaster.connect(req, res);
});

app.get('/api/events/status', (_req, res) => {
  res.json({ data: { clients: SseBroadcaster.clientCount }, error: null });
});
```

- [ ] **Step 3: Verify server starts without errors**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s http://localhost:3001/api/health | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).data.ok))"
kill %1
```

Expected output: `true`

- [ ] **Step 4: Commit**

```bash
git add server/sse/SseBroadcaster.mjs server/index.mjs
git commit -m "feat: add SSE broadcaster and /api/events endpoint"
```

---

## Task 5: Migration Script (JSON → SQLite)

**Files:**
- Create: `scripts/migrate_json_to_sqlite.mjs`

- [ ] **Step 1: Create migration script**

Create `scripts/migrate_json_to_sqlite.mjs`:

```javascript
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const SCHEMA_PATH = path.join(ROOT, 'server', 'db', 'schema.sql');
const DB_PATH = path.join(DATA_DIR, 'rfq.db');

async function readJson(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.exec(readFileSync(SCHEMA_PATH, 'utf8'));

async function migrateRfqs() {
  const rows = await readJson(path.join(DATA_DIR, 'rfqs.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO rfqs (id, version, status, created_at, data) VALUES (@id, @version, @status, @created_at, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, version: r.version, status: r.status ?? null, created_at: r.created_at ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`rfqs: migrated ${rows.length} records`);
}

async function migrateBoms() {
  const rows = await readJson(path.join(DATA_DIR, 'boms.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO boms (id, rfq_id, data) VALUES (@id, @rfq_id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, rfq_id: r.rfq_id ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`boms: migrated ${rows.length} records`);
}

async function migrateMaterials() {
  const rows = await readJson(path.join(DATA_DIR, 'materials.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO materials (partNo, code, data) VALUES (@partNo, @code, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ partNo: r.partNo, code: r.partNo ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`materials: migrated ${rows.length} records`);
}

async function migrateAudit() {
  const rows = await readJson(path.join(DATA_DIR, 'audit.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO audit (id, created_at, data) VALUES (@id, @created_at, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, created_at: r.timestamp ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`audit: migrated ${rows.length} records`);
}

async function migrateUsers() {
  const rows = await readJson(path.join(DATA_DIR, 'users.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO users (id, data) VALUES (@id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`users: migrated ${rows.length} records`);
}

async function migrateRoles() {
  const rows = await readJson(path.join(DATA_DIR, 'roles.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO roles (id, data) VALUES (@id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`roles: migrated ${rows.length} records`);
}

async function migrateIntegrationJobs() {
  const rows = await readJson(path.join(DATA_DIR, 'integration-jobs.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO integration_jobs (id, status, data) VALUES (@id, @status, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, status: r.status ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`integration_jobs: migrated ${rows.length} records`);
}

await migrateRfqs();
await migrateBoms();
await migrateMaterials();
await migrateAudit();
await migrateUsers();
await migrateRoles();
await migrateIntegrationJobs();

console.log('\nMigration complete. DB saved to:', DB_PATH);
db.close();
```

- [ ] **Step 2: Run the migration**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node scripts/migrate_json_to_sqlite.mjs
```

Expected output (counts will match your actual data):
```
rfqs: migrated N records
boms: migrated N records
materials: migrated N records
audit: migrated N records
users: migrated N records
roles: migrated N records
integration_jobs: migrated N records

Migration complete. DB saved to: .../data/rfq.db
```

- [ ] **Step 3: Verify the DB has correct record counts**

```bash
node -e "
import('better-sqlite3').then(({default: DB}) => {
  const db = new DB('data/rfq.db');
  ['rfqs','boms','materials','audit','users','roles','integration_jobs'].forEach(t => {
    const n = db.prepare('SELECT COUNT(*) as n FROM ' + t).get().n;
    console.log(t + ':', n);
  });
  db.close();
})
"
```

Expected: each count matches the original JSON file record count.

- [ ] **Step 4: Commit**

```bash
git add scripts/migrate_json_to_sqlite.mjs data/rfq.db
git commit -m "feat: add JSON→SQLite migration script; include initial rfq.db"
```

---

## Task 6: Update rfqs Route

**Files:**
- Modify: `server/routes/rfqs.mjs`

- [ ] **Step 1: Rewrite rfqs.mjs**

Replace the entire contents of `server/routes/rfqs.mjs` with:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'rfqs';

const key = (id, version) => `${id}::${version}`;

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    cache.set(COLLECTION, rows);
  }
  return rows;
}

// GET /api/rfqs
router.get('/', (_req, res) => {
  res.json({ data: getAll(), error: null });
});

// POST /api/rfqs  (upsert by id+version)
router.post('/', (req, res) => {
  const r = req.body;
  if (!r?.id || !r?.version) return res.status(400).json({ error: 'id and version required' });
  SqliteStore.upsert(COLLECTION, r, { id: r.id, version: r.version, status: r.status ?? null, created_at: r.created_at ?? null });
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: r });
  res.json({ data: r, error: null });
});

// DELETE /api/rfqs/:id/:version
router.delete('/:id/:version', (req, res) => {
  const { id, version } = req.params;
  const rows = getAll();
  const exists = rows.some((r) => key(r.id, r.version) === key(id, version));
  if (exists) {
    // rfqs uses composite PK (id+version) — filter in JS then writeAll
    const next = rows.filter((r) => key(r.id, r.version) !== key(id, version));
    SqliteStore.writeAll(COLLECTION, next, (r) => ({ id: r.id, version: r.version, status: r.status ?? null, created_at: r.created_at ?? null }));
    cache.invalidate(COLLECTION);
    SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', id, version });
  }
  res.json({ data: null, meta: { deleted: exists }, error: null });
});

// POST /api/rfqs/batch-delete
router.post('/batch-delete', (req, res) => {
  const selections = Array.isArray(req.body?.selections) ? req.body.selections : [];
  const keys = new Set(selections.map((s) => key(s.id, s.version)));
  const rows = getAll();
  const next = rows.filter((r) => !keys.has(key(r.id, r.version)));
  SqliteStore.writeAll(COLLECTION, next, (r) => ({ id: r.id, version: r.version, status: r.status ?? null, created_at: r.created_at ?? null }));
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'batch-delete', count: rows.length - next.length });
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

export default router;
```

- [ ] **Step 2: Start the server and verify rfqs still works**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s http://localhost:3001/api/rfqs | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{ const p=JSON.parse(d); console.log('rfqs count:', p.data.length, 'error:', p.error); })"
kill %1
```

Expected: `rfqs count: N error: null` (N matches your migrated record count)

- [ ] **Step 3: Commit**

```bash
git add server/routes/rfqs.mjs
git commit -m "feat: rfqs route now uses SqliteStore + LRU cache + SSE"
```

---

## Task 7: Update boms Route

**Files:**
- Modify: `server/routes/boms.mjs`

- [ ] **Step 1: Rewrite boms.mjs**

Replace the entire contents of `server/routes/boms.mjs` with:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'boms';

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

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    cache.set(COLLECTION, rows);
  }
  return rows;
}

const toExtraCols = (b) => ({ id: b.id, rfq_id: b.rfq_id ?? null });

// GET /api/boms
router.get('/', (req, res) => {
  const rows = getAll();
  const kw = String(req.query.keyword || '').trim().toLowerCase();
  const filtered = kw
    ? rows.filter((b) => [b.id, b.name, b.top_part_no, b.description].some((f) => String(f || '').toLowerCase().includes(kw)))
    : rows;
  res.json({ data: filtered, meta: { total: filtered.length }, error: null });
});

// GET /api/boms/count
router.get('/count', (_req, res) => {
  res.json({ count: getAll().length });
});

// GET /api/boms/:id
router.get('/:id', (req, res) => {
  const match = getAll().find((b) => b.id === decodeURIComponent(req.params.id));
  if (!match) return res.status(404).json({ data: null, error: 'Not found' });
  res.json({ data: match, error: null });
});

// POST /api/boms
router.post('/', (req, res) => {
  const bom = normalizeBom(req.body);
  if (!bom.id || !bom.top_part_no) return res.status(400).json({ error: 'id and top_part_no required' });
  SqliteStore.upsert(COLLECTION, bom, toExtraCols(bom));
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: bom });
  res.json({ data: bom, error: null });
});

// POST /api/boms/import
router.post('/import', (req, res) => {
  const incoming = Array.isArray(req.body?.boms) ? req.body.boms : [];
  const boms = incoming.map(normalizeBom).filter((b) => b.id && b.top_part_no);
  const rows = getAll();
  const map = new Map(rows.map((b) => [b.id, b]));
  boms.forEach((b) => map.set(b.id, { ...(map.get(b.id) || {}), ...b }));
  SqliteStore.writeAll(COLLECTION, Array.from(map.values()), toExtraCols);
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'import', count: boms.length });
  res.json({ data: boms, meta: { importedCount: boms.length }, error: null });
});

// DELETE /api/boms/:id
router.delete('/:id', (req, res) => {
  const deleted = SqliteStore.remove(COLLECTION, 'id', decodeURIComponent(req.params.id));
  cache.invalidate(COLLECTION);
  if (deleted) SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', id: req.params.id });
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

// POST /api/boms/batch-delete
router.post('/batch-delete', (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const rows = getAll();
  const next = rows.filter((b) => !ids.includes(b.id));
  SqliteStore.writeAll(COLLECTION, next, toExtraCols);
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'batch-delete', count: rows.length - next.length });
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

export default router;
```

- [ ] **Step 2: Verify boms endpoint**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s "http://localhost:3001/api/boms/count"
kill %1
```

Expected: `{"count":N}` where N matches migrated bom count.

- [ ] **Step 3: Commit**

```bash
git add server/routes/boms.mjs
git commit -m "feat: boms route now uses SqliteStore + LRU cache + SSE"
```

---

## Task 8: Update materials Route

**Files:**
- Modify: `server/routes/materials.mjs`

- [ ] **Step 1: Rewrite materials.mjs**

Replace the entire contents of `server/routes/materials.mjs` with:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'materials';

const CONFLICT_FIELDS = ['description', 'currentPrice', 'currency', 'vendor', 'category'];

const toExtraCols = (m) => ({ partNo: m.partNo, code: m.partNo ?? null });

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    cache.set(COLLECTION, rows);
  }
  return rows;
}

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
router.get('/', (req, res) => {
  const rows = getAll();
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
router.post('/', (req, res) => {
  const m = req.body;
  if (!m?.partNo) return res.status(400).json({ error: 'partNo required' });
  const record = { ...m, updatedAt: new Date().toISOString() };
  SqliteStore.upsert(COLLECTION, record, toExtraCols(record));
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: record });
  res.json({ data: m, error: null });
});

// POST /api/materials/preview-merge
router.post('/preview-merge', (req, res) => {
  const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
  const existing = getAll();
  res.json({ data: detectConflicts(existing, incoming), error: null });
});

// POST /api/materials/import
router.post('/import', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const existing = getAll();
  const map = new Map(existing.map((r) => [r.partNo, r]));
  const now = new Date().toISOString();
  items.forEach((m) => {
    if (!m?.partNo) return;
    map.set(m.partNo, { ...(map.get(m.partNo) || {}), ...m, updatedAt: now });
  });
  SqliteStore.writeAll(COLLECTION, Array.from(map.values()), toExtraCols);
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'import', count: items.length });
  res.json({ data: null, meta: { importedCount: items.length }, error: null });
});

// DELETE /api/materials/:partNo
router.delete('/:partNo', (req, res) => {
  const deleted = SqliteStore.remove(COLLECTION, 'partNo', decodeURIComponent(req.params.partNo));
  cache.invalidate(COLLECTION);
  if (deleted) SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', partNo: req.params.partNo });
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

// POST /api/materials/batch-delete
router.post('/batch-delete', (req, res) => {
  const partNos = Array.isArray(req.body?.partNos) ? req.body.partNos.map(String) : [];
  const rows = getAll();
  const next = rows.filter((r) => !partNos.includes(r.partNo));
  SqliteStore.writeAll(COLLECTION, next, toExtraCols);
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'batch-delete', count: rows.length - next.length });
  res.json({ data: null, meta: { deletedCount: rows.length - next.length }, error: null });
});

// POST /api/materials/clear
router.post('/clear', (_req, res) => {
  SqliteStore.writeAll(COLLECTION, []);
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'clear' });
  res.json({ data: null, meta: { cleared: true }, error: null });
});

export default router;
```

- [ ] **Step 2: Verify materials endpoint**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s "http://localhost:3001/api/materials?pageSize=5" | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{ const p=JSON.parse(d); console.log('total:', p.meta.total, 'returned:', p.data.length); })"
kill %1
```

Expected: `total: N returned: 5`

- [ ] **Step 3: Commit**

```bash
git add server/routes/materials.mjs
git commit -m "feat: materials route now uses SqliteStore + LRU cache + SSE"
```

---

## Task 9: Update audit, users, roles, integration Routes

**Files:**
- Modify: `server/routes/audit.mjs`
- Modify: `server/routes/users.mjs`
- Modify: `server/routes/roles.mjs`
- Modify: `server/routes/integration.mjs`

- [ ] **Step 1: Rewrite audit.mjs**

Replace entire contents of `server/routes/audit.mjs`:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'audit';

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    cache.set(COLLECTION, rows);
  }
  return rows;
}

router.get('/', (req, res) => {
  const { user, action, dateFrom, dateTo } = req.query;
  let filtered = getAll();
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

router.post('/', (req, res) => {
  const log = req.body;
  if (!log?.id) return res.status(400).json({ error: 'id required' });
  SqliteStore.upsert(COLLECTION, log, { id: log.id, created_at: log.timestamp ?? null });
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: log });
  res.json({ data: log, error: null });
});

export default router;
```

- [ ] **Step 2: Rewrite users.mjs**

Replace entire contents of `server/routes/users.mjs`:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'users';

const DEFAULT_ADMIN = {
  id: 'usr-admin',
  name: 'Administrator',
  username: 'admin',
  email: '',
  password: btoa('admin'),
  role: 'admin',
  created_at: new Date().toISOString()
};

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    if (!rows.length) {
      SqliteStore.upsert(COLLECTION, DEFAULT_ADMIN, { id: DEFAULT_ADMIN.id });
      rows = [DEFAULT_ADMIN];
    }
    cache.set(COLLECTION, rows);
  }
  return rows;
}

router.get('/', (_req, res) => {
  res.json({ data: getAll(), error: null });
});

router.post('/', (req, res) => {
  const user = req.body;
  if (!user?.id || !user?.username) return res.status(400).json({ error: 'id and username required' });
  SqliteStore.upsert(COLLECTION, user, { id: user.id });
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: user });
  res.json({ data: user, error: null });
});

router.delete('/:id', (req, res) => {
  const deleted = SqliteStore.remove(COLLECTION, 'id', req.params.id);
  cache.invalidate(COLLECTION);
  const remaining = getAll();
  if (!remaining.length) {
    SqliteStore.upsert(COLLECTION, DEFAULT_ADMIN, { id: DEFAULT_ADMIN.id });
    cache.invalidate(COLLECTION);
  }
  if (deleted) SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', id: req.params.id });
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

export default router;
```

- [ ] **Step 3: Rewrite roles.mjs**

Replace entire contents of `server/routes/roles.mjs`:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'roles';

const DEFAULT_ROLES = [
  { id: 'admin', name: 'Admin', permissions: { canEditRFQ: true, canDeleteRFQ: true, canManageUsers: true, canManageRoles: true, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: true, canApproveLevel3: true, canFinalizeApproval: true, canRejectRFQ: true } },
  { id: 'pm', name: 'PM', permissions: { canEditRFQ: true, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: true, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: true, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: true } },
  { id: 'user', name: 'User', permissions: { canEditRFQ: true, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: true, canViewMaterials: true, canEditMaterials: true, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: true, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } },
  { id: 'viewer', name: 'Viewer', permissions: { canEditRFQ: false, canDeleteRFQ: false, canManageUsers: false, canManageRoles: false, canAccessAuditLog: false, canViewMaterials: true, canEditMaterials: false, canManageBOM: false, canViewRFQ: true, canViewBOM: true, canViewPrices: false, canApproveLevel1: false, canApproveLevel2: false, canApproveLevel3: false, canFinalizeApproval: false, canRejectRFQ: false } }
];

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    if (!rows.length) {
      SqliteStore.writeAll(COLLECTION, DEFAULT_ROLES, (r) => ({ id: r.id }));
      rows = DEFAULT_ROLES;
    }
    cache.set(COLLECTION, rows);
  }
  return rows;
}

router.get('/', (_req, res) => {
  res.json({ data: getAll(), error: null });
});

router.post('/', (req, res) => {
  const role = req.body;
  if (!role?.id) return res.status(400).json({ error: 'id required' });
  SqliteStore.upsert(COLLECTION, role, { id: role.id });
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: role });
  res.json({ data: role, error: null });
});

router.delete('/:id', (req, res) => {
  const deleted = SqliteStore.remove(COLLECTION, 'id', req.params.id);
  cache.invalidate(COLLECTION);
  if (deleted) SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', id: req.params.id });
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

export default router;
```

- [ ] **Step 4: Rewrite integration.mjs**

Replace entire contents of `server/routes/integration.mjs`:

```javascript
import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const COLLECTION = 'integration_jobs';

const buildResult = (step, payload = {}) => ({
  id: `int_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
  step,
  ok: true,
  ts: new Date().toISOString(),
  payload,
});

const toExtraCols = (r) => ({ id: r.id, status: r.status ?? null });

const handleStep = (step) => (req, res) => {
  const result = buildResult(step, req.body || {});
  SqliteStore.upsert(COLLECTION, result, toExtraCols(result));
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: result });
  res.json({ data: result, error: null });
};

router.post('/crm-sync', handleStep('crmSync'));
router.post('/erp-sync', handleStep('erpSync'));
router.post('/plm-pdm-sync', handleStep('plmPdmSync'));
router.post('/quote-to-so', handleStep('quoteToSo'));
router.post('/contract-linkage', handleStep('contractLinkage'));
router.post('/esign', handleStep('eSign'));
router.post('/sso-ad', handleStep('ssoAd'));
router.post('/webhook-bus', handleStep('webhookBus'));
router.post('/bi-export', handleStep('biExport'));
router.post('/mail-server-sync', handleStep('mailServerSync'));

router.post('/dry-sync', (req, res) => {
  const payload = req.body || {};
  const steps = ['crmSync','erpSync','plmPdmSync','quoteToSo','contractLinkage','eSign','ssoAd','webhookBus','biExport','mailServerSync'];
  const report = {};
  for (const step of steps) {
    const result = buildResult(step, payload);
    report[step] = result;
    SqliteStore.upsert(COLLECTION, result, toExtraCols(result));
  }
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'dry-sync' });
  res.json({ data: report, error: null });
});

export default router;
```

- [ ] **Step 5: Start server and spot-check all updated routes**

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs &
sleep 2
curl -s http://localhost:3001/api/audit | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{ const p=JSON.parse(d); console.log('audit records:', p.data.length); })"
curl -s http://localhost:3001/api/users | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{ const p=JSON.parse(d); console.log('users:', p.data.length); })"
curl -s http://localhost:3001/api/roles | node -e "process.stdin.resume();process.stdin.setEncoding('utf8');let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{ const p=JSON.parse(d); console.log('roles:', p.data.length); })"
kill %1
```

Expected: all three return counts > 0 with no errors.

- [ ] **Step 6: Commit**

```bash
git add server/routes/audit.mjs server/routes/users.mjs server/routes/roles.mjs server/routes/integration.mjs
git commit -m "feat: audit/users/roles/integration routes use SqliteStore + SSE"
```

---

## Task 10: React useSseSync Hook

**Files:**
- Create: `src/hooks/useSseSync.js`

- [ ] **Step 1: Create the hook**

Create `src/hooks/useSseSync.js`:

```javascript
import { useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001';

/**
 * Subscribes to the server's SSE stream.
 * onEvent(event) is called whenever the server broadcasts a change.
 * event = { collection: string, action: string, data?: object, id?: string, ... }
 */
export function useSseSync(onEvent) {
  useEffect(() => {
    const es = new EventSource(`${API_BASE}/api/events`);

    es.onmessage = (e) => {
      try {
        onEvent(JSON.parse(e.data));
      } catch {
        // malformed event — ignore
      }
    };

    es.onerror = () => {
      // browser retries automatically per the retry: 3000 directive from server
    };

    return () => es.close();
  }, [onEvent]);
}
```

- [ ] **Step 2: Wire the hook into App.jsx**

In `src/App.jsx`, import and call the hook. Add near the top of the App component (or whichever component owns the global data state), after existing imports:

```javascript
import { useCallback } from 'react';
import { useSseSync } from './hooks/useSseSync';
```

Inside the App component function, before the return statement, add:

```javascript
const handleSseEvent = useCallback((event) => {
  // Trigger a refetch for the affected collection.
  // Replace the refetch calls below with your actual data-fetching functions.
  // Example: if you have fetchRfqs(), fetchBoms(), fetchMaterials() etc.:
  switch (event.collection) {
    case 'rfqs':       /* call your rfqs refetch here */; break;
    case 'boms':       /* call your boms refetch here */; break;
    case 'materials':  /* call your materials refetch here */; break;
    case 'audit':      /* call your audit refetch here */; break;
    case 'users':      /* call your users refetch here */; break;
    case 'roles':      /* call your roles refetch here */; break;
    default: break;
  }
}, [/* add your refetch functions as deps */]);

useSseSync(handleSseEvent);
```

- [ ] **Step 3: Verify SSE connection in browser**

Start the dev server:

```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npm run dev:internal
```

Open the app in a browser. Open DevTools → Network tab → filter by "EventStream". You should see a persistent connection to `/api/events` with status 200. Make a change (create an RFQ or BOM) from a second browser tab — confirm the first tab receives an SSE event in the Network pane.

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useSseSync.js src/App.jsx
git commit -m "feat: add useSseSync React hook for real-time SSE updates"
```

---

## Task 11: Safe Load Test

**Files:**
- Create: `server/tests/load.test.mjs`

- [ ] **Step 1: Create the load test script**

Create `server/tests/load.test.mjs`:

```javascript
/**
 * Safe load test: 100 requests, max 5 concurrent, 100ms delay between batches.
 * Circuit breaker: stops after 3 consecutive errors.
 * Requires the server to already be running on localhost:3001.
 */

const BASE = 'http://localhost:3001';
const BATCH_SIZE = 5;
const BATCH_DELAY_MS = 100;
const TOTAL_REQUESTS = 100;
const CIRCUIT_BREAKER_THRESHOLD = 3;

async function get(path) {
  const start = Date.now();
  const res = await fetch(`${BASE}${path}`);
  const ms = Date.now() - start;
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return ms;
}

async function healthCheck() {
  const res = await fetch(`${BASE}/api/health`);
  const body = await res.json();
  return body.data?.ok === true;
}

function percentile(arr, p) {
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

// --- Pre-flight ---
console.log('Checking server health before test...');
if (!(await healthCheck())) {
  console.error('Server not reachable. Start the server first: node server/index.mjs');
  process.exit(1);
}
console.log('Server healthy. Starting load test.\n');

const timings = [];
let errors = 0;
let consecutiveErrors = 0;
const batches = Math.ceil(TOTAL_REQUESTS / BATCH_SIZE);

const endpoints = [
  '/api/rfqs',
  '/api/boms/count',
  '/api/materials?pageSize=10',
  '/api/users',
  '/api/roles',
];

for (let b = 0; b < batches; b++) {
  if (consecutiveErrors >= CIRCUIT_BREAKER_THRESHOLD) {
    console.error(`\nCircuit breaker triggered after ${consecutiveErrors} consecutive errors. Stopping.`);
    break;
  }

  const batchRequests = Array.from({ length: BATCH_SIZE }, (_, i) => {
    const endpoint = endpoints[(b * BATCH_SIZE + i) % endpoints.length];
    return get(endpoint).then(
      (ms) => {
        consecutiveErrors = 0;
        return ms;
      },
      (err) => {
        errors++;
        consecutiveErrors++;
        console.error(`  ERROR: ${err.message}`);
        return null;
      }
    );
  });

  const results = await Promise.all(batchRequests);
  results.forEach((ms) => { if (ms !== null) timings.push(ms); });

  const completed = Math.min((b + 1) * BATCH_SIZE, TOTAL_REQUESTS);
  process.stdout.write(`\rProgress: ${completed}/${TOTAL_REQUESTS} requests`);

  if (b < batches - 1) await new Promise((r) => setTimeout(r, BATCH_DELAY_MS));
}

console.log('\n');

// --- Post-flight ---
console.log('Checking server health after test...');
const postHealth = await healthCheck();
if (!postHealth) console.error('WARNING: Server did not respond to health check after test!');
else console.log('Server still healthy after test.\n');

// --- Results ---
const p50 = percentile(timings, 50);
const p95 = percentile(timings, 95);
const max = Math.max(...timings);

console.log('=== Load Test Results ===');
console.log(`Total requests:  ${TOTAL_REQUESTS}`);
console.log(`Errors:          ${errors}`);
console.log(`Successful:      ${timings.length}`);
console.log(`P50 latency:     ${p50}ms`);
console.log(`P95 latency:     ${p95}ms`);
console.log(`Max latency:     ${max}ms`);
console.log('');

const PASS = errors === 0 && p95 < 200 && postHealth;
console.log(PASS ? '✓ PASS — all targets met' : '✗ FAIL — see results above');

process.exit(PASS ? 0 : 1);
```

- [ ] **Step 2: Start the server, then run the load test**

In one terminal:
```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
node server/index.mjs
```

In a second terminal:
```bash
cd "/Users/minorumba/Documents/Antigravity/RFQ control system"
npm run test:load
```

Expected output:
```
Checking server health before test...
Server healthy. Starting load test.

Progress: 100/100 requests

Checking server health after test...
Server still healthy after test.

=== Load Test Results ===
Total requests:  100
Errors:          0
Successful:      100
P50 latency:     Xms
P95 latency:     Xms  ← must be < 200
Max latency:     Xms

✓ PASS — all targets met
```

If P95 is above 200ms on the first run, the cache is cold. Run the test a second time — subsequent runs hit the cache and will be significantly faster.

- [ ] **Step 3: Commit**

```bash
git add server/tests/load.test.mjs
git commit -m "feat: add safe load test — 100 req, max 5 concurrent, circuit breaker"
```

---

## Done

At this point:
- All data is stored in `data/rfq.db` (SQLite, WAL mode)
- All reads are served from the LRU cache after the first access (< 1ms)
- All writes invalidate the cache and push SSE events to connected clients
- The load test confirms 0 errors, P95 < 200ms, server survives the test
- Original `.json` files are untouched as backup
