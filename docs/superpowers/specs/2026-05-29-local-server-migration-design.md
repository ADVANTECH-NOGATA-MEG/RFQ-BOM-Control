# Local Server Migration Design
**Date:** 2026-05-29
**Status:** Approved

## Problem

All application data (RFQ, Materials, Users, Roles, Audit Log) is stored in browser-local storage (localStorage / IndexedDB) or Supabase. This means:
- Clearing or reinstalling the Electron app wipes all data
- Different launch methods (Electron vs browser vs dev server) each have isolated storage
- Cannot share data across multiple users on a network

## Goal

Move all data to disk-backed JSON files served by a local Express server. Architecture must support future migration to a shared internal network server with minimal frontend changes.

## Architecture

```
RFQ Control System
├── server/
│   ├── index.mjs               ← Express entry point
│   ├── config.mjs              ← Centralised settings
│   ├── routes/
│   │   ├── boms.mjs
│   │   ├── rfqs.mjs
│   │   ├── materials.mjs
│   │   ├── users.mjs
│   │   ├── roles.mjs
│   │   └── audit.mjs
│   ├── data/
│   │   └── JsonStore.mjs       ← Generic read/write with file locking
│   └── backup/
│       └── BackupService.mjs   ← Scheduled + on-startup backup
│
├── data/
│   ├── boms.json
│   ├── rfqs.json
│   ├── materials.json
│   ├── users.json
│   ├── roles.json
│   ├── audit.json
│   └── backups/
│       └── YYYY-MM-DD/         ← Daily snapshots
│
└── src/services/
    ├── api.js                  ← Unified fetch wrapper (reads VITE_API_BASE_URL)
    ├── BOMService.js
    ├── StorageService.js
    ├── MaterialService.js
    ├── UserService.js
    ├── RoleService.js
    └── AuditService.js
```

## Server

### config.mjs

```js
export const DATA_DIR = './data'
export const BACKUP_DIR = './data/backups'
export const BACKUP_RETAIN_DAYS = 30
export const PORT = 3000
export const BACKUP_ENABLED = true       // toggle auto-backup on/off
export const BACKUP_CRON = '0 2 * * *'  // daily at 02:00
```

`BACKUP_ENABLED` can be toggled from the app's admin UI (writes to this file) without touching other code.

### JsonStore.mjs

Generic utility used by all routes. Public API:
- `readAll(file)` — read and parse a JSON array from disk
- `writeAll(file, rows)` — write array to disk atomically (write to `.tmp`, then rename)
- `upsert(file, id, record)` — insert or replace by id field
- `remove(file, id)` — filter out by id field

Atomic write (tmp → rename) prevents partial writes from corrupting files.

### BackupService.mjs

- On server start: copy `data/*.json` → `data/backups/YYYY-MM-DD/` (only if `BACKUP_ENABLED`)
- Scheduled job (`BACKUP_CRON`): same copy operation
- After each backup: delete folders older than `BACKUP_RETAIN_DAYS`
- `BACKUP_ENABLED = false` disables both startup and scheduled backups

## API Endpoints

All endpoints prefixed with `/api/`.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Server status |
| GET/POST | `/api/boms` | List / upsert BOM |
| DELETE | `/api/boms/:id` | Delete BOM |
| POST | `/api/boms/import` | Batch import BOMs |
| POST | `/api/boms/batch-delete` | Batch delete BOMs |
| GET/POST | `/api/rfqs` | List / upsert RFQ |
| DELETE | `/api/rfqs/:id/:version` | Delete RFQ |
| POST | `/api/rfqs/batch-delete` | Batch delete RFQs |
| GET/POST | `/api/materials` | List (supports `?keyword=`) / upsert Material |
| DELETE | `/api/materials/:partNo` | Delete Material |
| POST | `/api/materials/batch-delete` | Batch delete Materials |
| GET/POST | `/api/users` | List / upsert User |
| DELETE | `/api/users/:id` | Delete User |
| GET/POST | `/api/roles` | List / upsert Role |
| DELETE | `/api/roles/:id` | Delete Role |
| GET/POST | `/api/audit` | List / append Audit Log entry |
| GET | `/api/backup/status` | Last backup time, enabled state |
| POST | `/api/backup/trigger` | Manual backup trigger |

## Frontend Changes

### src/services/api.js (new file)

Thin fetch wrapper:
- Reads `VITE_API_BASE_URL` (default `http://127.0.0.1:3000`)
- Exposes `get(path)`, `post(path, body)`, `del(path)` helpers
- Throws on non-2xx responses with parsed error message

### Service files

Each service is rewritten to call HTTP endpoints via `api.js`. All Supabase imports, localStorage reads/writes, and IndexedDB logic are removed.

**Data shape changes:**
- `rfqs.json`: each RFQ record now includes `exchangeRateSnapshot`, `approvalTrail`, and `closeTime` fields inline (previously scattered across separate localStorage keys)
- `users.json`: seeded with default admin on first write if file is empty
- `roles.json`: seeded with default roles on first write if file is empty

### .env / vite.config.js

`VITE_API_BASE_URL` defaults to `http://127.0.0.1:3000`. To point to a shared network server, change this one value — no frontend code changes needed.

## Migration of Existing Data

On first server start, if `data/*.json` files are missing, they are created as empty arrays (`[]`). Users and roles files are seeded with defaults.

Existing localStorage / IndexedDB data is not auto-migrated (data was already lost). Fresh start from disk.

## Backup

- Storage: `data/backups/YYYY-MM-DD/` containing copies of all `data/*.json`
- Retention: 30 days (configurable via `BACKUP_RETAIN_DAYS`)
- Triggers: server startup + daily cron (`BACKUP_CRON`)
- Toggle: `BACKUP_ENABLED` in `config.mjs`; also exposed via admin UI through `/api/backup/status` + config write endpoint

## Future: Multi-User Network Server

To move from single-machine to shared internal server:
1. Deploy `server/` on the fixed machine
2. Change `VITE_API_BASE_URL` on each client machine to the server's internal IP
3. Rebuild frontend (`npm run build`) and redistribute

No frontend logic changes required.

## Out of Scope

- Authentication / access control on the API (no change from current behaviour)
- Real-time sync between clients (not needed for current use case)
- External cloud backup (phase 2)
