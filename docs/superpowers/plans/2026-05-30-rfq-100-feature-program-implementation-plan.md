# RFQ 100-Feature Program Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement all 100 approved RFQ features with preserved UI style, sub-level feature placement, dashboard analytics expansion, dual 0.5s SLO compliance, and >=100 passing automated test runs.

**Architecture:** Keep current React + Express + JSON store architecture, add modular domain services and feature flags, and introduce measurable SLO instrumentation at UI/API boundaries. Preserve existing top navigation and inject all new capabilities into sub-level tabs, drawers, and detail panels under existing pages.

**Tech Stack:** React, Vite, Express, Vitest, Testing Library, JSON persistence layer, existing i18n framework.

---

## Scope Check and Decomposition

This spec covers multiple independent subsystems. Execute as one coordinated program with these implementation tracks:

1. Foundation + feature registry + SLO instrumentation
2. RFQ intake + workflow + approvals
3. Pricing + quote generation
4. Customer interaction + external integrations
5. Dashboard analytics + governance/compliance
6. AI productivity + ops/reliability hardening
7. Full verification (>=100 tests + performance gates)

This plan is the program-level execution spine. If needed, split into per-track plan files after Task 2.

## File Structure Map (target)

**Create**
- `src/services/featureFlags.js`
- `src/services/latencyMetricsService.js`
- `src/services/RFQIntakeService.js`
- `src/services/WorkflowService.js`
- `src/services/PricingService.js`
- `src/services/QuoteVersionService.js`
- `src/services/CustomerInteractionService.js`
- `src/services/AnalyticsService.js`
- `src/services/ComplianceService.js`
- `src/services/OpsReliabilityService.js`
- `src/services/__tests__/latencyMetricsService.test.js`
- `src/services/__tests__/RFQIntakeService.test.js`
- `src/services/__tests__/WorkflowService.test.js`
- `src/services/__tests__/PricingService.test.js`
- `src/services/__tests__/QuoteVersionService.test.js`
- `src/services/__tests__/CustomerInteractionService.test.js`
- `src/services/__tests__/AnalyticsService.test.js`
- `src/services/__tests__/ComplianceService.test.js`
- `src/services/__tests__/OpsReliabilityService.test.js`
- `src/pages/__tests__/QuotationManagement.subfeatures.test.jsx`
- `src/pages/__tests__/OverviewDashboard.analytics.test.jsx`
- `src/pages/__tests__/slo.interaction.test.jsx`
- `server/middleware/requestMetrics.js`
- `server/routes/dashboardAnalytics.js`
- `server/routes/rfqIntake.js`
- `server/routes/pricing.js`
- `server/routes/customerInteractions.js`
- `server/routes/compliance.js`
- `server/routes/ops.js`
- `server/tests/api.slo.test.js`
- `docs/superpowers/runbooks/2026-05-30-rfq-100-feature-rollout-runbook.md`

**Modify**
- `src/pages/QuotationManagement.jsx`
- `src/pages/OverviewDashboard.jsx`
- `src/services/api.js`
- `src/services/StorageService.js`
- `src/i18n/locales/en/common.json`
- `src/i18n/locales/zh-TW/common.json`
- `src/i18n/locales/ja/common.json`
- `server/index.js`
- `server/routes/rfqs.js`
- `package.json`

---

### Task 1: Foundation Feature Registry and Contracts

**Files:**
- Create: `src/services/featureFlags.js`
- Modify: `src/services/api.js`
- Test: `src/services/__tests__/featureFlags.test.js`

- [ ] **Step 1: Write failing test for feature registry resolution**

```js
import { describe, it, expect } from 'vitest';
import { isFeatureEnabled, getFeatureGroupStatus } from '../featureFlags';

describe('featureFlags', () => {
  it('returns false for unknown feature and true for known enabled feature', () => {
    expect(isFeatureEnabled('unknown')).toBe(false);
    expect(isFeatureEnabled('rfq.intake.wizard')).toBe(true);
  });

  it('returns grouped status summary', () => {
    const summary = getFeatureGroupStatus('rfq.intake');
    expect(summary.total).toBeGreaterThan(0);
    expect(summary.enabled).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -- src/services/__tests__/featureFlags.test.js`
Expected: FAIL (module/function missing)

- [ ] **Step 3: Implement minimal feature registry**

```js
// src/services/featureFlags.js
const FEATURES = {
  'rfq.intake.wizard': true,
  'rfq.intake.batchImport': true,
  'rfq.workflow.stateMachine': true,
  'dashboard.analytics.expanded': true,
};

export const isFeatureEnabled = (key) => !!FEATURES[key];

export const getFeatureGroupStatus = (prefix) => {
  const keys = Object.keys(FEATURES).filter((k) => k.startsWith(prefix));
  const enabled = keys.filter((k) => FEATURES[k]).length;
  return { total: keys.length, enabled };
};

export default FEATURES;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -- src/services/__tests__/featureFlags.test.js`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/featureFlags.js src/services/__tests__/featureFlags.test.js
git commit -m "feat: add feature flag registry for 100-feature program"
```

### Task 2: UI/API Latency Instrumentation (0.5s SLO Gate)

**Files:**
- Create: `src/services/latencyMetricsService.js`, `server/middleware/requestMetrics.js`
- Modify: `src/pages/QuotationManagement.jsx`, `server/index.js`
- Test: `src/services/__tests__/latencyMetricsService.test.js`, `src/pages/__tests__/slo.interaction.test.jsx`

- [ ] **Step 1: Write failing unit test for UI latency collector**

```js
import { describe, it, expect } from 'vitest';
import { recordInteraction, getInteractionP95 } from '../latencyMetricsService';

describe('latencyMetricsService', () => {
  it('calculates p95 and enforces <=500ms threshold', () => {
    [120, 180, 220, 260, 300, 340, 380, 410, 450, 490].forEach((ms) => {
      recordInteraction('rfq.save', ms);
    });
    expect(getInteractionP95('rfq.save')).toBeLessThanOrEqual(500);
  });
});
```

- [ ] **Step 2: Run failing test**

Run: `npm run test -- src/services/__tests__/latencyMetricsService.test.js`
Expected: FAIL

- [ ] **Step 3: Implement collector + middleware hooks**

```js
// src/services/latencyMetricsService.js
const store = new Map();

export const recordInteraction = (key, ms) => {
  const arr = store.get(key) || [];
  arr.push(ms);
  if (arr.length > 1000) arr.shift();
  store.set(key, arr);
};

export const getInteractionP95 = (key) => {
  const arr = [...(store.get(key) || [])].sort((a, b) => a - b);
  if (!arr.length) return 0;
  const idx = Math.min(arr.length - 1, Math.floor(arr.length * 0.95));
  return arr[idx];
};
```

- [ ] **Step 4: Add API request-duration middleware and expose in health endpoint**

Run: `npm run test -- src/services/__tests__/latencyMetricsService.test.js src/pages/__tests__/slo.interaction.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/services/latencyMetricsService.js server/middleware/requestMetrics.js server/index.js src/pages/QuotationManagement.jsx src/services/__tests__/latencyMetricsService.test.js src/pages/__tests__/slo.interaction.test.jsx
git commit -m "feat: add UI and API latency instrumentation for 0.5s SLO"
```

### Task 3: QuotationManagement Sub-Level Feature Containers

**Files:**
- Modify: `src/pages/QuotationManagement.jsx`
- Test: `src/pages/__tests__/QuotationManagement.subfeatures.test.jsx`

- [ ] **Step 1: Write failing UI test for sub-level tabs/drawers**
- [ ] **Step 2: Implement sub-level sections (Intake/Pricing/Approval/Versioning/Follow-up/Risk)**
- [ ] **Step 3: Keep existing top-level style tokens/classes unchanged**
- [ ] **Step 4: Verify test pass**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/pages/__tests__/QuotationManagement.subfeatures.test.jsx`

### Task 4: RFQ Intake Module (10 features)

**Files:**
- Create: `src/services/RFQIntakeService.js`
- Modify: `src/services/StorageService.js`, `server/routes/rfqIntake.js`
- Test: `src/services/__tests__/RFQIntakeService.test.js`

- [ ] **Step 1: Write failing tests for wizard/batch import/duplicate detect/SLA countdown**
- [ ] **Step 2: Implement intake validators, ID generation, duplicate hash, priority tags**
- [ ] **Step 3: Add intake routes and schema validation**
- [ ] **Step 4: Run tests and fix**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/services/__tests__/RFQIntakeService.test.js`

### Task 5: Workflow + Approval Module (10 features)

**Files:**
- Create: `src/services/WorkflowService.js`
- Modify: `src/services/StorageService.js`, `server/routes/rfqs.js`
- Test: `src/services/__tests__/WorkflowService.test.js`

- [ ] **Step 1: Write failing tests for state machine, escalation, delegation, audit trace**
- [ ] **Step 2: Implement explicit transition map and guard rules**
- [ ] **Step 3: Add work queue and mention thread APIs**
- [ ] **Step 4: Verify pass**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/services/__tests__/WorkflowService.test.js`

### Task 6: Pricing and Quote Generation Modules (25 features)

**Files:**
- Create: `src/services/PricingService.js`, `src/services/QuoteVersionService.js`, `server/routes/pricing.js`
- Modify: `src/pages/QuotationManagement.jsx`
- Test: `src/services/__tests__/PricingService.test.js`, `src/services/__tests__/QuoteVersionService.test.js`

- [ ] **Step 1: Write failing tests for margin floor, discount authority, tier pricing, quote version diff**
- [ ] **Step 2: Implement pricing engine core and snapshot model**
- [ ] **Step 3: Implement quote versioning + export contract**
- [ ] **Step 4: Pass all tests**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/services/__tests__/PricingService.test.js src/services/__tests__/QuoteVersionService.test.js`

### Task 7: Customer Interaction + Integrations Modules (20 features)

**Files:**
- Create: `src/services/CustomerInteractionService.js`, `server/routes/customerInteractions.js`
- Modify: `src/services/api.js`
- Test: `src/services/__tests__/CustomerInteractionService.test.js`

- [ ] **Step 1: Write failing tests for send tracking/counter-offer/follow-up automation**
- [ ] **Step 2: Implement event ledger and next-best-action logic**
- [ ] **Step 3: Add connector stubs for CRM/ERP/PLM/e-sign/webhook/BI**
- [ ] **Step 4: Verify test pass**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/services/__tests__/CustomerInteractionService.test.js`

### Task 8: Dashboard Analytics Expansion (10+ indicators)

**Files:**
- Create: `src/services/AnalyticsService.js`, `server/routes/dashboardAnalytics.js`
- Modify: `src/pages/OverviewDashboard.jsx`, `src/services/DashboardMetricsService.js`
- Test: `src/pages/__tests__/OverviewDashboard.analytics.test.jsx`, `src/services/__tests__/AnalyticsService.test.js`

- [ ] **Step 1: Write failing tests for new indicator groups + drilldown**
- [ ] **Step 2: Implement analytics aggregator and filters**
- [ ] **Step 3: Wire dashboard cards without changing top-level visual style**
- [ ] **Step 4: Verify pass**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/pages/__tests__/OverviewDashboard.analytics.test.jsx src/services/__tests__/AnalyticsService.test.js`

### Task 9: Governance + Compliance + Reliability Modules (15 features)

**Files:**
- Create: `src/services/ComplianceService.js`, `src/services/OpsReliabilityService.js`, `server/routes/compliance.js`, `server/routes/ops.js`
- Modify: `src/services/RoleService.js`, `src/services/AuditService.js`
- Test: `src/services/__tests__/ComplianceService.test.js`, `src/services/__tests__/OpsReliabilityService.test.js`

- [ ] **Step 1: Write failing tests for field-level ACL, lock policy, anomaly alerts, retry/fallback**
- [ ] **Step 2: Implement compliance guards and immutable lock behavior**
- [ ] **Step 3: Implement reliability monitor/read-retry/compensation flow**
- [ ] **Step 4: Verify pass**
- [ ] **Step 5: Commit**

Run: `npm run test -- src/services/__tests__/ComplianceService.test.js src/services/__tests__/OpsReliabilityService.test.js`

### Task 10: i18n Expansion for New Sub-Features

**Files:**
- Modify: `src/i18n/locales/en/common.json`, `src/i18n/locales/zh-TW/common.json`, `src/i18n/locales/ja/common.json`
- Test: `src/i18n/__tests__/translator.test.js`

- [ ] **Step 1: Add translation keys for all new sub-level sections and dashboard indicators**
- [ ] **Step 2: Add/adjust i18n tests for key presence**
- [ ] **Step 3: Verify pass**
- [ ] **Step 4: Commit**

Run: `npm run test -- src/i18n/__tests__/translator.test.js`

### Task 11: 100+ Test Matrix and CI Gate Enforcement

**Files:**
- Modify: `package.json`
- Create: `server/tests/api.slo.test.js`, `docs/superpowers/runbooks/2026-05-30-rfq-100-feature-rollout-runbook.md`

- [ ] **Step 1: Define test scripts for unit/integration/e2e/perf**
- [ ] **Step 2: Add CI command that executes >=100 tests and fails on any failure**
- [ ] **Step 3: Add performance gate checks for UI/API P95 <=500ms**
- [ ] **Step 4: Run full suite and capture report**
- [ ] **Step 5: Commit**

Run: `npm run test:all`
Expected: `100+ tests passed`, `SLO gate passed`

### Task 12: Final Program Verification and Release Readiness

**Files:**
- Modify: `docs/superpowers/runbooks/2026-05-30-rfq-100-feature-rollout-runbook.md`

- [ ] **Step 1: Map all 100 features to implementation artifact and test ID**
- [ ] **Step 2: Verify no unhandled errors in critical flows**
- [ ] **Step 3: Verify read-failure recovery paths are user-visible**
- [ ] **Step 4: Verify dashboard indicators and drilldowns available**
- [ ] **Step 5: Commit release-readiness checklist**

Run:
- `npm run test:all`
- `npm run test -- src/pages/__tests__/OverviewDashboard.analytics.test.jsx`
- `npm run test -- src/pages/__tests__/slo.interaction.test.jsx`

---

## Spec Coverage Self-Review

- Full 100-feature integration: covered by Tasks 4-9 + Task 12 traceability map.
- 0.5s response target (UI + API): covered by Tasks 2 and 11.
- Preserve style + sub-level placement: covered by Tasks 3 and 8.
- Expanded dashboard analytics: covered by Task 8.
- No error/read issues: covered by Tasks 9 and 12.
- >=100 test executions: covered by Task 11 plus track tests.

## Placeholder Scan

No `TBD`/`TODO` placeholders intentionally left in execution steps.

## Execution Notes

- Keep commits scoped per task.
- Do not bundle multiple modules in one commit.
- If any task reveals overgrown file boundaries, split service files before adding additional feature logic.
