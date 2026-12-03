# RFQ Cutover Runbook (2026-04-22)

## T-30 min
- Confirm DB access and admin operator on-call
- Trigger full backup snapshot
- Confirm rollback artifact availability

## T-10 min
- Announce maintenance start
- Freeze writes and pause batch imports

## T+0 to T+15
- Apply DB changes
- Deploy app build
- Run smoke checks: login, overview, db-control, import dry-run

## Rollback
- Restore latest backup snapshot
- Redeploy previous build artifact
- Verify smoke checks

## Verification Record
- lint: FAIL (existing repo-wide lint issues outside this upgrade scope, including `electron/main.js` and pre-existing hook/unused-var errors in legacy pages)
- test: PASS (`4 files`, `7 tests`)
- build: PASS (`vite build` completed, dist artifacts generated)
