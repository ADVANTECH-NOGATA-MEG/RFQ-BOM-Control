# RFQ Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the approved RFQ upgrade with a faster dashboard workflow, admin-only database operations + backup visibility, and safer intelligent import flow with auditability.

**Architecture:** Keep the existing React + Supabase service pattern, add focused services for dashboard metrics and database operations, and extend existing import mapping logic with confidence + content-based scoring. Use explicit admin guards in routes/UI and centralized audit logging for all sensitive operations.

**Tech Stack:** React 19, Vite, Supabase JS, React Router, XLSX, Vitest, React Testing Library

---

## Scope Check

The approved spec includes three subsystems (Dashboard UX, Admin DB/Backup, Import Intelligence). They are independent in implementation but intentionally released together. This single plan keeps them in separate tasks so each is testable and rollback-friendly.

## File Structure Map

- Create: `src/services/DashboardMetricsService.js`
  - Responsibility: Aggregate dashboard KPI, funnel, and alert data from existing services.
- Create: `src/services/DatabaseOpsService.js`
  - Responsibility: Admin-only DB health, table stats, backup metadata read/write, restore-point listing.
- Create: `src/pages/DatabaseControl.jsx`
  - Responsibility: Admin UI for DB health, backups, restore points, and operation audit trail.
- Create: `src/services/ImportValidationService.js`
  - Responsibility: Dry-run, row-level validation, and import report generation.
- Create: `src/services/__tests__/ColumnMapper.test.js`
  - Responsibility: Header/content recognition and confidence behavior tests.
- Create: `src/services/__tests__/ImportValidationService.test.js`
  - Responsibility: Import validation and row-error behavior tests.
- Create: `src/pages/__tests__/DatabaseControl.test.jsx`
  - Responsibility: Admin-only visibility and backup action UX tests.
- Create: `src/pages/__tests__/OverviewDashboard.test.jsx`
  - Responsibility: KPI/funnel/alerts rendering tests.
- Create: `src/test/setup.js`
  - Responsibility: Global test setup and matchers.
- Modify: `package.json`
  - Add test scripts and test dependencies.
- Modify: `vite.config.js`
  - Add Vitest test config.
- Modify: `src/App.jsx`
  - Add protected route for `/db-control` (admin only).
- Modify: `src/pages/Dashboard.jsx`
  - Add admin navigation entry for Database Control.
- Modify: `src/pages/OverviewDashboard.jsx`
  - Replace local data fetch logic with DashboardMetricsService.
- Modify: `src/services/ColumnMapper.js`
  - Add content-aware scoring and deterministic confidence thresholds.
- Modify: `src/pages/BOMManagement.jsx`
  - Enforce low-confidence confirmation, dry-run preview, and import report export.
- Modify: `src/services/AuditService.js`
  - Add typed helpers for backup/import actions.

### Task 1: Testing Foundation and Guardrails

**Files:**
- Create: `src/test/setup.js`
- Modify: `package.json`
- Modify: `vite.config.js`

- [ ] **Step 1: Write the failing test bootstrap file reference**

```js
// src/test/setup.js
import '@testing-library/jest-dom';
```

- [ ] **Step 2: Add test scripts and dependencies**

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "vitest": "^2.1.9",
    "@testing-library/react": "^16.1.0",
    "@testing-library/jest-dom": "^6.6.3",
    "jsdom": "^25.0.1"
  }
}
```

- [ ] **Step 3: Add Vitest config in Vite config**

```js
// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
    css: true
  }
});
```

- [ ] **Step 4: Run dependency install and test command**

Run: `npm install && npm run test`
Expected: test runner executes successfully (may show 0 test files before Task 2)

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json vite.config.js src/test/setup.js
git commit -m "chore: add vitest test foundation"
```

### Task 2: Dashboard Metrics, Funnel, and Alerts Upgrade

**Files:**
- Create: `src/services/DashboardMetricsService.js`
- Create: `src/pages/__tests__/OverviewDashboard.test.jsx`
- Modify: `src/pages/OverviewDashboard.jsx`
- Modify: `src/services/StorageService.js`

- [ ] **Step 1: Write failing dashboard metrics test**

```jsx
// src/pages/__tests__/OverviewDashboard.test.jsx
import { render, screen } from '@testing-library/react';
import OverviewDashboard from '../OverviewDashboard';
import { vi } from 'vitest';

vi.mock('../../services/DashboardMetricsService', () => ({
  DashboardMetricsService: {
    getOverview: vi.fn().mockResolvedValue({
      kpis: { rfqTotal: 12, overdue: 2, weeklyCloseRate: 78 },
      funnel: { draft: 3, submitted: 4, approved: 3, rejected: 2, closed: 0 },
      alerts: [{ type: 'overdue', message: '2 RFQs are overdue' }]
    })
  }
}));

test('renders KPI and overdue alert', async () => {
  render(<OverviewDashboard />);
  expect(await screen.findByText(/12/i)).toBeInTheDocument();
  expect(await screen.findByText(/2 RFQs are overdue/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- src/pages/__tests__/OverviewDashboard.test.jsx`
Expected: FAIL with missing `DashboardMetricsService` or missing rendered content

- [ ] **Step 3: Implement DashboardMetricsService and wire dashboard**

```js
// src/services/DashboardMetricsService.js
import { StorageService } from './StorageService';

export const DashboardMetricsService = {
  async getOverview() {
    const rfqs = await StorageService.getRFQs();
    const now = Date.now();
    const byStatus = (s) => rfqs.filter(r => String(r.status || 'draft').toLowerCase() === s).length;

    const overdue = rfqs.filter(r => {
      const t = new Date(r.timestamp).getTime();
      return Number.isFinite(t) && now - t > 7 * 24 * 60 * 60 * 1000 && !['approved', 'rejected', 'closed'].includes(String(r.status || '').toLowerCase());
    }).length;

    const closed = byStatus('approved') + byStatus('rejected') + byStatus('closed');
    const weeklyCloseRate = rfqs.length ? Math.round((closed / rfqs.length) * 100) : 0;

    return {
      kpis: { rfqTotal: rfqs.length, overdue, weeklyCloseRate },
      funnel: {
        draft: byStatus('draft'),
        submitted: byStatus('submitted'),
        comparison: byStatus('comparison'),
        approved: byStatus('approved'),
        rejected: byStatus('rejected')
      },
      alerts: overdue ? [{ type: 'overdue', message: `${overdue} RFQs are overdue` }] : []
    };
  }
};
```

- [ ] **Step 4: Run tests and lint**

Run: `npm run test -- src/pages/__tests__/OverviewDashboard.test.jsx && npm run lint`
Expected: PASS for test and no new lint errors in touched files

- [ ] **Step 5: Commit**

```bash
git add src/services/DashboardMetricsService.js src/pages/OverviewDashboard.jsx src/pages/__tests__/OverviewDashboard.test.jsx src/services/StorageService.js
git commit -m "feat: add dashboard metrics funnel and alert pipeline"
```

### Task 3: Admin Database Control and Scheduled Backup Visibility

**Files:**
- Create: `src/services/DatabaseOpsService.js`
- Create: `src/pages/DatabaseControl.jsx`
- Create: `src/pages/__tests__/DatabaseControl.test.jsx`
- Modify: `src/App.jsx`
- Modify: `src/pages/Dashboard.jsx`
- Modify: `src/services/AuditService.js`

- [ ] **Step 1: Write failing admin page access test**

```jsx
// src/pages/__tests__/DatabaseControl.test.jsx
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../../App';
import { vi } from 'vitest';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { role: 'admin', name: 'Admin', permissions: {} }, logout: vi.fn() }),
  AuthProvider: ({ children }) => children
}));

test('admin can access database control route', async () => {
  render(
    <MemoryRouter initialEntries={['/db-control']}>
      <App />
    </MemoryRouter>
  );
  expect(await screen.findByText(/Database Control/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- src/pages/__tests__/DatabaseControl.test.jsx`
Expected: FAIL because `/db-control` route or page does not exist

- [ ] **Step 3: Implement database ops service and page**

```js
// src/services/DatabaseOpsService.js
import { supabase } from '../supabaseClient';
import { AuditService } from './AuditService';

export const DatabaseOpsService = {
  async getHealth() {
    const started = performance.now();
    const { error } = await supabase.from('rfqs').select('id', { head: true, count: 'exact' });
    return {
      healthy: !error,
      latencyMs: Math.round(performance.now() - started),
      lastError: error?.message || null
    };
  },

  async getTableStats() {
    const tables = ['rfqs', 'materials', 'bom_list', 'audit_logs'];
    const result = [];
    for (const t of tables) {
      const { count } = await supabase.from(t).select('*', { head: true, count: 'exact' });
      result.push({ table: t, count: count || 0 });
    }
    return result;
  },

  async createBackupSnapshot(operator) {
    const snapshot = { id: `backup-${Date.now()}`, createdAt: new Date().toISOString(), type: 'manual' };
    localStorage.setItem('rfq_last_backup_snapshot', JSON.stringify(snapshot));
    await AuditService.logAction(operator, 'BACKUP_CREATE', 'database', snapshot.id);
    return snapshot;
  }
};
```

```jsx
// src/pages/DatabaseControl.jsx
import { useEffect, useState } from 'react';
import { DatabaseOpsService } from '../services/DatabaseOpsService';

export default function DatabaseControl() {
  const [health, setHealth] = useState(null);
  const [tables, setTables] = useState([]);

  useEffect(() => {
    DatabaseOpsService.getHealth().then(setHealth);
    DatabaseOpsService.getTableStats().then(setTables);
  }, []);

  return (
    <div>
      <h2>Database Control</h2>
      <p>{health?.healthy ? 'Healthy' : 'Unhealthy'}</p>
      <ul>{tables.map(t => <li key={t.table}>{t.table}: {t.count}</li>)}</ul>
    </div>
  );
}
```

- [ ] **Step 4: Add admin route + sidebar entry and run tests**

Run: `npm run test -- src/pages/__tests__/DatabaseControl.test.jsx && npm run lint`
Expected: PASS test and lints for touched files

- [ ] **Step 5: Commit**

```bash
git add src/services/DatabaseOpsService.js src/pages/DatabaseControl.jsx src/pages/__tests__/DatabaseControl.test.jsx src/App.jsx src/pages/Dashboard.jsx src/services/AuditService.js
git commit -m "feat: add admin database control and backup snapshot visibility"
```

### Task 4: Intelligent Import (Content-Aware Mapping + Dry-Run)

**Files:**
- Create: `src/services/ImportValidationService.js`
- Create: `src/services/__tests__/ColumnMapper.test.js`
- Create: `src/services/__tests__/ImportValidationService.test.js`
- Modify: `src/services/ColumnMapper.js`
- Modify: `src/pages/BOMManagement.jsx`

- [ ] **Step 1: Write failing mapping confidence + dry-run tests**

```js
// src/services/__tests__/ColumnMapper.test.js
import { analyzeHeaders } from '../ColumnMapper';

test('marks known alias as exact confidence', () => {
  const { mapping } = analyzeHeaders(['MPN', '單價'], 'material');
  expect(mapping.mpn).toBe(0);
  expect(mapping.currentPrice).toBe(1);
});

test('produces suggestion for near-miss header', () => {
  const { suggestions } = analyzeHeaders(['manufaturer part number'], 'material');
  expect(suggestions.length).toBeGreaterThan(0);
});
```

```js
// src/services/__tests__/ImportValidationService.test.js
import { ImportValidationService } from '../ImportValidationService';

test('dryRun reports missing required fields', () => {
  const out = ImportValidationService.dryRun([
    { partNo: '', qty: 2 },
    { partNo: 'ABC', qty: 0 }
  ]);
  expect(out.valid).toBe(false);
  expect(out.errors.length).toBe(2);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm run test -- src/services/__tests__/ColumnMapper.test.js src/services/__tests__/ImportValidationService.test.js`
Expected: FAIL because ImportValidationService does not exist and behavior is incomplete

- [ ] **Step 3: Implement dry-run validator and content-aware scoring**

```js
// src/services/ImportValidationService.js
export const ImportValidationService = {
  dryRun(rows) {
    const errors = [];
    rows.forEach((row, idx) => {
      if (!row.partNo) errors.push({ row: idx + 1, field: 'partNo', message: 'Part number is required' });
      if (!(Number(row.qty) > 0)) errors.push({ row: idx + 1, field: 'qty', message: 'Quantity must be > 0' });
    });
    return { valid: errors.length === 0, totalRows: rows.length, errors };
  }
};
```

```js
// in src/services/ColumnMapper.js (new helper + scoring usage)
function scoreByContent(headerName, sampleValues = []) {
  const joined = sampleValues.join(' ').toLowerCase();
  let score = 0;
  if (/usd|jpy|twd|eur/.test(joined)) score += 0.25;
  if (/^\d+(\.\d+)?$/.test(String(sampleValues[0] || ''))) score += 0.15;
  if (/part|pn|mpn|料號/.test(headerName.toLowerCase())) score += 0.2;
  return Math.min(score, 0.4);
}
```

- [ ] **Step 4: Integrate dry-run + review gate into BOM import flow and run tests**

Run: `npm run test -- src/services/__tests__/ColumnMapper.test.js src/services/__tests__/ImportValidationService.test.js && npm run lint`
Expected: PASS tests; lint clean for touched files

- [ ] **Step 5: Commit**

```bash
git add src/services/ImportValidationService.js src/services/ColumnMapper.js src/pages/BOMManagement.jsx src/services/__tests__/ColumnMapper.test.js src/services/__tests__/ImportValidationService.test.js
git commit -m "feat: add intelligent import dry-run validation and confidence gating"
```

### Task 5: Cutover Safety, Runbook, and Final Verification

**Files:**
- Create: `docs/superpowers/runbooks/2026-04-22-rfq-cutover-runbook.md`
- Modify: `README.md`

- [ ] **Step 1: Write runbook with minute-by-minute cutover checklist**

```md
# RFQ Cutover Runbook (2026-04-22)

## T-30 min
- Confirm DB access and admin operator on-call
- Trigger full backup snapshot

## T-10 min
- Announce maintenance start
- Freeze writes

## T+0 to T+15
- Apply DB changes
- Deploy app build
- Run smoke checks: login, overview, db-control, import dry-run

## Rollback
- Restore latest backup snapshot
- Redeploy previous build artifact
- Verify smoke checks
```

- [ ] **Step 2: Add operations section in README**

```md
## Operations
- Admin database control page: `#/db-control`
- Backup snapshot must be taken before high-risk releases
- Import now supports dry-run validation and row-level error reports
```

- [ ] **Step 3: Run full verification**

Run: `npm run lint && npm run test && npm run build`
Expected: all commands PASS

- [ ] **Step 4: Record verification output in runbook**

```md
## Verification Record
- lint: PASS
- test: PASS
- build: PASS
```

- [ ] **Step 5: Commit**

```bash
git add docs/superpowers/runbooks/2026-04-22-rfq-cutover-runbook.md README.md
git commit -m "docs: add rfq cutover runbook and ops guidance"
```

## Plan Self-Review

- Spec coverage: Dashboard/UX, Admin DB + backup, intelligent import, risk control, auditability, and 15-minute cutover constraints are each mapped to dedicated tasks.
- Placeholder scan: no TBD/TODO markers and no unspecified “handle later” steps.
- Type consistency: new services use existing service naming style (`XxxService`) and route naming keeps existing hash route pattern.
