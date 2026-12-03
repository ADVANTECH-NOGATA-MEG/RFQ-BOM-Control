# Backup Restore Feature Design

**Date:** 2026-05-31
**Scope:** DatabaseControl page — restore live data from a selected backup snapshot

---

## Problem

The system already creates automatic and manual backup snapshots under `data/backups/`. There is no UI or API to restore from them. Users must manually copy files to recover data.

---

## Design

### Architecture

Three layers: server service → HTTP endpoint → frontend UI.

### 1. `server/backup/BackupService.mjs` — two new methods

**`listBackups()`**
- Reads `BACKUP_DIR` with `fs.readdir`
- Returns only directories matching `YYYY-MM-DD-{label}` pattern
- Each entry: `{ name, date, label, files[] }` where `files` lists which of the 6 known JSON files are present
- Sorted newest first (by folder name, lexicographic descending)

**`restoreFromBackup(name)`**
- Validates `name` with `path.basename(name) === name` to prevent path traversal
- Step 1: Creates a `pre-restore` snapshot via `copySnapshot('pre-restore')` — preserves current live data before overwriting
- Step 2: Copies each file from `BACKUP_DIR/{name}/{file}` to `DATA_DIR/{file}` for each of the 6 `DATA_FILES`
- If a file is missing in the selected backup, skips it (does not delete the live version)
- Returns `{ restored: string[], skipped: string[], preRestoreAt: string }`

### 2. `server/index.mjs` — two new routes

```
GET  /api/backup/list           → { data: BackupEntry[], error }
POST /api/backup/restore        → { data: RestoreResult, error }
  body: { name: string }
```

The restore endpoint returns 400 if `name` fails the path traversal check.

### 3. `src/services/DatabaseOpsService.js` — two new methods

- `listBackups()` — calls `GET /api/backup/list`
- `restoreFromBackup(name)` — calls `POST /api/backup/restore` with `{ name }`

### 4. `src/pages/DatabaseControl.jsx` — new "由備份復原" section

- On page mount, loads backup list alongside existing health/table/backup status calls
- Displays a `<select>` dropdown, options labelled as `{date} ({label})` newest first
- "執行復原" button, disabled while no backup is selected or restore is in progress
- On success: shows "已復原。復原前快照已建立：{preRestoreAt}" and refreshes backup status so the new pre-restore snapshot appears
- On error: shows error message inline

### 5. i18n — 3 locale files (zh-TW, en, ja)

New keys under `db.*`:
- `restoreTitle` — section heading
- `selectBackup` — dropdown placeholder
- `restoreButton` — button label
- `restoring` — button label while in progress
- `restoreSuccess` — success message with `{preRestoreAt}` interpolation
- `restoreFailed` — error message with `{message}` interpolation
- `noBackupsFound` — shown when backup list is empty

---

## Safety Constraints

| Constraint | Implementation |
|---|---|
| Path traversal prevention | `path.basename(name) === name` check on server |
| Only known files restored | Iterate `DATA_FILES` constant, never user-supplied paths |
| Pre-restore snapshot | Always created before any file is overwritten |
| Missing files in backup | Skipped silently, live file retained |

---

## Out of Scope

- Selective file restore (restore only boms.json, not others)
- Deleting backup snapshots from the UI
- Downloading backup files as ZIP
