# DB Performance Optimization Design

**Date:** 2026-06-03  
**Goal:** Support 20 concurrent LAN users; frontend read latency < 0.2s; 100-run load test with 0 errors.

---

## Problem Statement

The current data layer uses flat JSON files (`JsonStore.mjs`). Every GET parses the entire file from disk; every write rewrites the entire file through a serialized queue. With `boms.json` at ~400k lines and `materials.json` at ~280k lines, a single read takes hundreds of milliseconds — far above the 0.2s target. There is no caching, no indexing, and no real-time sync between clients.

---

## Requirements

- **Concurrency:** 20 simultaneous LAN users
- **Read latency:** click-to-response < 200ms (end-to-end)
- **Reliability:** 100 consecutive load-test requests with 0 errors
- **Real-time sync:** when user A writes a record, user B sees it without manual refresh
- **Data growth:** dataset expected to grow 2–5× over 6 months
- **Single-machine constraint:** server and load test run on the same machine — test must not overload the system

---

## Chosen Approach: SQLite + LRU Cache + SSE

Three complementary layers working together:

1. **SQLite** (`better-sqlite3`) — replaces JSON files as the persistent store
2. **LRU in-memory cache** — serves hot reads from RAM, invalidated on write
3. **SSE broadcaster** — pushes write events to all connected clients in real time

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  20 LAN users (React frontend)                           │
│  ┌─────────┐   ┌─────────┐  ...  ┌─────────┐           │
│  │Client A │   │Client B │       │Client T │           │
└──┴────┬────┴───┴────┬────┴───────┴────┬────┴───────────┘
        │ HTTP GET/POST      │ SSE subscription
        ▼                    ▼
┌────────────────────────────────────────┐
│  Express Server (server/index.mjs)     │
│                                        │
│  ┌──────────────────────────────────┐  │
│  │ LRU Cache (in-memory)            │  │
│  │  rfqs      → full array          │  │
│  │  boms      → full array          │  │
│  │  materials → full array          │  │
│  │  ...       hit → 0–1ms           │  │
│  └──────────────┬───────────────────┘  │
│                 │ miss                 │
│  ┌──────────────▼───────────────────┐  │
│  │ SQLite (better-sqlite3)          │  │
│  │  indexed queries → 1–10ms        │  │
│  └──────────────┬───────────────────┘  │
│                 │ on write             │
│  ┌──────────────▼───────────────────┐  │
│  │ SSE Broadcaster                  │  │
│  │  → pushes to all connected users │  │
│  └──────────────────────────────────┘  │
└────────────────────────────────────────┘
```

**Read flow:** `cache.get(collection)` → hit: return immediately (<1ms) | miss: SQLite query → `cache.set` → return (<10ms)

**Write flow:** SQLite write → `cache.invalidate(collection)` → SSE broadcast → respond to caller

---

## SQLite Schema

All tables use a `data TEXT` column storing the full JSON record. This means the existing API response format is preserved — no frontend changes needed. Key filterable fields are extracted as indexed columns.

```sql
CREATE TABLE rfqs (
  id         TEXT NOT NULL,
  version    TEXT NOT NULL,
  status     TEXT,
  created_at TEXT,
  data       TEXT NOT NULL,
  PRIMARY KEY (id, version)
);
CREATE INDEX idx_rfqs_status     ON rfqs(status);
CREATE INDEX idx_rfqs_created_at ON rfqs(created_at);

CREATE TABLE boms (
  id     TEXT PRIMARY KEY,
  rfq_id TEXT,
  data   TEXT NOT NULL
);
CREATE INDEX idx_boms_rfq_id ON boms(rfq_id);

CREATE TABLE materials (
  id   TEXT PRIMARY KEY,
  code TEXT,
  data TEXT NOT NULL
);
CREATE INDEX idx_materials_code ON materials(code);

CREATE TABLE audit (
  id         TEXT PRIMARY KEY,
  created_at TEXT,
  data       TEXT NOT NULL
);
CREATE INDEX idx_audit_created_at ON audit(created_at);

CREATE TABLE users (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE roles (id TEXT PRIMARY KEY, data TEXT NOT NULL);

CREATE TABLE integration_jobs (
  id     TEXT PRIMARY KEY,
  status TEXT,
  data   TEXT NOT NULL
);
CREATE INDEX idx_integration_jobs_status ON integration_jobs(status);
```

SQLite file location: `data/rfq.db`. Original `.json` files are retained as backup.

---

## LRU Cache

**File:** `server/cache/LruCache.mjs`

- Keyed by collection name (`rfqs`, `boms`, `materials`, etc.)
- Value: full array of records for that collection
- Max 10 collections (LRU eviction beyond that)
- Invalidated per-collection on any write to that collection
- `clear()` method used after backup restore

**Memory estimate (worst case, 5× growth):**

| Collection | Current | At 5× growth |
|-----------|---------|-------------|
| boms | ~40 MB | ~200 MB |
| materials | ~28 MB | ~140 MB |
| others | ~3 MB | ~15 MB |
| **Total** | **~71 MB** | **~355 MB** |

A standard LAN server with 4–16 GB RAM handles this comfortably.

---

## SSE Real-Time Sync

**File:** `server/sse/SseBroadcaster.mjs`

```
GET /api/events  →  SSE connection endpoint
```

- Server maintains a `Set` of active response objects
- Disconnected clients removed on `req.on('close')`
- Heartbeat `:ping` every 30 seconds to prevent LAN proxy timeouts
- Browser native auto-reconnect with `retry: 3000`

**Event format:**
```json
{ "collection": "rfqs", "action": "upsert", "data": { ...record } }
{ "collection": "boms", "action": "delete", "id": "bom-123" }
```

**Client hook:** `src/hooks/useSseSync.js`  
Subscribes on mount, parses events, updates corresponding React state.

---

## Load Test

**File:** `server/tests/load.test.mjs`  
**Run:** `npm run test:load`

### Safety constraints (single-machine)

| Parameter | Value |
|-----------|-------|
| Max concurrency per batch | 5 |
| Delay between batches | 100ms |
| Total requests | 100 |
| Circuit breaker | Stop after 3 consecutive errors |
| Pre/post health check | `GET /api/health` |

### Test scenarios

1. **Concurrent reads** — 5 parallel `GET /api/rfqs` × 20 batches → all cache hits after batch 1
2. **Mixed read/write** — 3 reads + 2 writes per batch × 20 batches → verify cache invalidation and consistency
3. **Large collection** — 100 sequential `GET /api/materials` → first request cache miss (<500ms), subsequent hits (<10ms)

### Pass criteria

| Metric | Target |
|--------|--------|
| Error count | 0 / 100 |
| P50 response | < 50ms |
| P95 response | < 200ms |
| Post-test health check | pass |

---

## Migration Plan

A one-time migration script (`scripts/migrate_json_to_sqlite.mjs`) reads each `.json` file and inserts all records into the corresponding SQLite table. Run once before switching the server to the new data layer. Original JSON files are kept as-is.

---

## New Files

| Path | Purpose |
|------|---------|
| `server/cache/LruCache.mjs` | LRU in-memory cache |
| `server/db/SqliteStore.mjs` | SQLite wrapper (replaces JsonStore) |
| `server/db/schema.sql` | Table + index definitions |
| `server/sse/SseBroadcaster.mjs` | SSE connection manager |
| `src/hooks/useSseSync.js` | React SSE subscription hook |
| `scripts/migrate_json_to_sqlite.mjs` | One-time JSON → SQLite migration |
| `server/tests/load.test.mjs` | Safe load test (100 req, max 5 concurrency) |

## Modified Files

| Path | Change |
|------|--------|
| `server/index.mjs` | Add `/api/events` SSE route |
| `server/routes/*.mjs` | Replace `JsonStore` calls with `SqliteStore` + cache + broadcast |
| `package.json` | Add `better-sqlite3` dependency; add `test:load` script |
