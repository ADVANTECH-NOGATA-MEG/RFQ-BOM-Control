# RFQ Control System Upgrade Design (2026-04-22)

## 1. Scope and Goals

This design defines a high-risk same-day rollout plan for upgrading the RFQ system across three planned phases, executed in one release window on **2026-04-22**, with a strict maximum downtime of **15 minutes**.

Requested upgrade scope:
- Dashboard upgrade
- Data import UX and intelligence upgrade
- More human-friendly, simple, intuitive, and faster operations
- Automatic column/content recognition during data input
- Admin-only database control visibility
- Scheduled database backup and restore readiness

Primary success principle:
- Balance speed, data accuracy, and governance
- Do not break existing operations

## 2. Delivery Strategy

Although functionally grouped as three phases, deployment is executed in one cutover window.

Functional phases:
1. Phase 1: Dashboard + operation UX optimization
2. Phase 2: Admin database control + backup management
3. Phase 3: Data import + intelligent recognition

Release model selected by stakeholder:
- Direct replacement rollout (highest risk)
- All three phases go live on 2026-04-22

## 3. Architecture and Cutover Plan

### 3.1 Rollout sequence
1. Database schema/permission updates
2. Service layer updates
3. Frontend page and workflow updates
4. Import engine activation

### 3.2 Downtime control (15 minutes max)
- Cutover window allows only mandatory, pre-validated changes
- No exploratory fixes inside downtime window
- Non-critical UI polish deferred outside outage window

### 3.3 Rollback protection
Before cutover:
- Full database backup (baseline restore point)
- Configuration snapshot
- Release artifact freeze

If failure occurs:
- Immediate rollback sequence: data restore -> application version rollback -> verification smoke checks

## 4. Dashboard and UX Design (Phase 1)

### 4.1 Dashboard modules
1. Operations KPI cards: RFQ count, quote progress, overdue count, weekly completion
2. Process funnel: draft -> inquiry -> comparison -> quoted -> closed
3. Alert panel: missing data, abnormal price, upcoming overdue, import failures
4. Quick actions: create RFQ, import data, open audit, trigger backup

### 4.2 UX behavior upgrades
1. Primary workflows reachable within 3 steps
2. Sticky filters (remember user preferences)
3. Inline editing for critical fields to reduce page switching
4. Unified status colors/messages for success/warn/error

### 4.3 Performance upgrades
1. Progressive block rendering on dashboard (KPI first)
2. Query caching with background refresh
3. Virtualized large tables and deferred render strategy
4. Keep first-interaction path lightweight

### 4.4 Backward-compatible operations
1. Preserve legacy route aliases
2. Keep business wording consistent with current operations
3. Provide fallback to legacy list view when needed

## 5. Admin Database Control and Backup (Phase 2)

### 5.1 Admin-only Database Control page
1. Connection health (availability, latency, latest error)
2. Core table status (row count, last write time, growth anomaly)
3. Backup center (last backup time, size, status, restore points)
4. Audit records (who/when/what for backup/restore/import operations)

### 5.2 Security and access
1. Visible and actionable only for `admin`
2. Secondary confirmation for high-risk actions
3. Immutable audit logs for sensitive operations

### 5.3 Scheduled backup policy
1. Daily incremental backups (off-peak)
2. Weekly full backup
3. Retention policy + automatic cleanup
4. Daily backup result notification (success/failure)

### 5.4 Outage alignment
1. Manual full backup right before cutover
2. Fast restore + rollback SOP when severe issues occur
3. One-screen visibility for latest restore points in admin panel

## 6. Data Import and Intelligent Recognition (Phase 3)

### 6.1 Import UX flow
1. Upload (Excel/CSV)
2. Automatic field recognition
3. User review only for uncertain mappings
4. Validation preview and error rows
5. One-click import with import report

### 6.2 Recognition model
Extend existing `ColumnMapper` approach:
1. Exact synonym matching (multi-language alias dictionary)
2. Partial matching
3. Fuzzy matching via string-distance scoring
4. Content-aware weighting (e.g., currency-like, quantity-like, part-number-like values)

### 6.3 Human-in-the-loop controls
1. Low-confidence mappings require explicit confirmation
2. Unmapped columns default to ignored but manually mappable
3. Mapping templates reusable for future uploads

### 6.4 Safety and audit
1. Dry-run before commit
2. Row-level error reporting (missing fields, invalid format, duplicate key)
3. Import action logged to audit (file, row count, operator, timestamp)
4. Batch-level import rollback support

## 7. Component Boundaries

- Dashboard module: visual metrics, alerts, and quick actions only
- Import intelligence module: header/content recognition and validation pipeline
- Admin DB control module: operational governance, backup/restore controls
- Audit module: cross-module traceability and compliance history

Each module has one primary responsibility and clear interfaces through service APIs.

## 8. Error Handling

- Cutover failure: immediate rollback SOP
- Import validation failure: no DB write, return actionable row errors
- Backup failure: admin alert + audit entry + retry policy
- Permission violation: deny action and log audit event

## 9. Testing and Verification Strategy

### 9.1 Pre-release validation
1. Dashboard smoke + performance sanity checks
2. Import recognition accuracy test with representative files
3. Admin authorization checks (`admin` vs non-admin)
4. Backup/restore drill in staging-like data set

### 9.2 Cutover checklist
1. Confirm baseline backup completed
2. Run migration and permission checks
3. Deploy updated services and frontend
4. Execute post-deploy smoke tests
5. Observe for first operational cycle

### 9.3 Success criteria
- Total outage <= 15 minutes
- Core workflows remain usable after cutover
- Import process produces auditable, correct outcomes
- Admin can view backup status and restore points

## 10. Risks and Mitigations

1. Risk: all-in-one direct replacement increases failure blast radius
- Mitigation: strict cutover checklist, prebuilt rollback package, freeze non-essential changes

2. Risk: import intelligence misclassification
- Mitigation: confidence gating + mandatory review for low-confidence mapping + dry-run

3. Risk: backup process not recoverable under pressure
- Mitigation: pre-release restore drill + explicit restore SOP in admin workflow

## 11. Out of Scope (for this release window)

- Non-essential visual redesign not required for usability/performance
- Experimental analytics beyond defined KPI dashboard
- Large refactors unrelated to the three approved upgrade tracks

## 12. Implementation Planning Hand-off

This design is approved section-by-section by stakeholder during brainstorming and is ready for implementation planning under the next skill stage.
