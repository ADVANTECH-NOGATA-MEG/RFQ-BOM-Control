# BOM Multi-Compare + Cost Visualization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable BOM Management compare flow for 2+ selected BOMs with automatic earliest-version baseline, target switching, BOM cost line trend, and cost-change waterfall in the compare modal.

**Architecture:** Keep modal-based compare UX and extend payload from pairwise (`bomA/bomB`) to timeline set (`boms + baselineId + targetId`). Add pure utility helpers for sorting, cost aggregation, and waterfall buckets so logic is testable independently from UI. Update BOMManagement selection gate and BOMCompareModal presentation layers to render trend + waterfall + baseline-vs-target diff table.

**Tech Stack:** React 19, Vite, Vitest, existing BOMComparer utility, CurrencyService, i18n JSON locale files.

---

### Task 1: Build Cost Timeline Utility Layer (TDD)

**Files:**
- Create: `src/utils/BOMCostCompare.js`
- Create: `src/utils/__tests__/BOMCostCompare.test.js`

- [ ] **Step 1: Write failing utility tests**

```js
// src/utils/__tests__/BOMCostCompare.test.js
import { describe, it, expect } from 'vitest';
import {
  sortBomsForTimeline,
  resolveBaselineAndDefaultTarget,
  calcBomTotalCost,
  buildCostTrendSeries,
  buildWaterfallBuckets,
} from '../BOMCostCompare';

describe('BOMCostCompare', () => {
  const boms = [
    { id: 'BOM-A', version: 'V3', updatedAt: '2026-06-01T00:00:00.000Z', items: [{ qty: 2, unitPrice: 10, currency: 'USD' }] },
    { id: 'BOM-A', version: 'V1', updatedAt: '2026-05-01T00:00:00.000Z', items: [{ qty: 1, unitPrice: 10, currency: 'USD' }] },
    { id: 'BOM-A', version: 'V2', updatedAt: '2026-05-20T00:00:00.000Z', items: [{ qty: 2, unitPrice: 9, currency: 'USD' }] },
  ];

  it('sorts by semantic version asc then updatedAt then id', () => {
    const sorted = sortBomsForTimeline(boms);
    expect(sorted.map((b) => b.version)).toEqual(['V1', 'V2', 'V3']);
  });

  it('resolves baseline as earliest and default target as latest', () => {
    const sorted = sortBomsForTimeline(boms);
    const r = resolveBaselineAndDefaultTarget(sorted);
    expect(r.baselineId).toBe('BOM-A::V1');
    expect(r.defaultTargetId).toBe('BOM-A::V3');
  });

  it('calculates total cost from qty * unitPrice', () => {
    const total = calcBomTotalCost(boms[0], 150, 'USD');
    expect(total.totalCostBaseUSD).toBe(20);
    expect(total.totalCostDisplay).toBe(20);
  });

  it('builds trend series in sorted order', () => {
    const s = buildCostTrendSeries(sortBomsForTimeline(boms), 150, 'USD');
    expect(s).toHaveLength(3);
    expect(s[0].label).toContain('V1');
  });

  it('builds waterfall buckets with net delta', () => {
    const baseline = { id: 'B1', version: 'V1', items: [{ partNo: 'P1', qty: 1, unitPrice: 10, currency: 'USD' }] };
    const target = { id: 'B1', version: 'V2', items: [{ partNo: 'P1', qty: 2, unitPrice: 15, currency: 'USD' }, { partNo: 'P2', qty: 1, unitPrice: 5, currency: 'USD' }] };
    const wf = buildWaterfallBuckets(baseline, target, 150, 'USD');
    expect(wf.netDelta).toBeGreaterThan(0);
    expect(wf.buckets.some((b) => b.key === 'added')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/utils/__tests__/BOMCostCompare.test.js`
Expected: FAIL (`Cannot find module '../BOMCostCompare'`)

- [ ] **Step 3: Implement minimal utility module**

```js
// src/utils/BOMCostCompare.js
import { CurrencyService } from '../services/CurrencyService';

const versionNum = (v = '') => Number(String(v).toUpperCase().replace(/[^\d]/g, '')) || 0;
const bomKey = (bom) => `${bom.id || 'BOM'}::${bom.version || 'V1'}`;

const toUsd = (value, currency, currentRate) => CurrencyService.convert(Number(value) || 0, currency || 'USD', 'USD', currentRate);
const fromUsd = (value, displayCurrency, currentRate) => CurrencyService.convert(Number(value) || 0, 'USD', displayCurrency || 'USD', currentRate);

export const sortBomsForTimeline = (boms = []) => [...boms].sort((a, b) => {
  const d1 = versionNum(a.version) - versionNum(b.version);
  if (d1 !== 0) return d1;
  const ta = new Date(a.updatedAt || 0).getTime();
  const tb = new Date(b.updatedAt || 0).getTime();
  if (ta !== tb) return ta - tb;
  return String(a.id || '').localeCompare(String(b.id || ''));
});

export const resolveBaselineAndDefaultTarget = (sortedBoms = []) => {
  if (!sortedBoms.length) return { baselineId: null, defaultTargetId: null };
  return {
    baselineId: bomKey(sortedBoms[0]),
    defaultTargetId: bomKey(sortedBoms[sortedBoms.length - 1]),
  };
};

export const calcBomTotalCost = (bom, currentRate, displayCurrency) => {
  const totalCostBaseUSD = (bom?.items || []).reduce((sum, it) => sum + toUsd((Number(it.qty) || 0) * (Number(it.unitPrice) || 0), it.currency, currentRate), 0);
  const totalCostDisplay = fromUsd(totalCostBaseUSD, displayCurrency, currentRate);
  return { totalCostBaseUSD, totalCostDisplay };
};

export const buildCostTrendSeries = (sortedBoms = [], currentRate, displayCurrency) => sortedBoms.map((bom) => ({
  key: bomKey(bom),
  label: `${bom.id || 'BOM'} ${bom.version || 'V1'}`,
  ...calcBomTotalCost(bom, currentRate, displayCurrency),
}));

export const buildWaterfallBuckets = (baseline, target, currentRate, displayCurrency) => {
  const bMap = new Map((baseline?.items || []).map((i) => [i.partNo || i.mpn || i.atjPartNo || JSON.stringify(i), i]));
  const tMap = new Map((target?.items || []).map((i) => [i.partNo || i.mpn || i.atjPartNo || JSON.stringify(i), i]));
  let added = 0; let removed = 0; let qtyChanged = 0; let priceChanged = 0;

  for (const [k, n] of tMap.entries()) {
    const o = bMap.get(k);
    if (!o) {
      added += toUsd((Number(n.qty) || 0) * (Number(n.unitPrice) || 0), n.currency, currentRate);
      continue;
    }
    const oq = Number(o.qty) || 0; const nq = Number(n.qty) || 0;
    const op = Number(o.unitPrice) || 0; const np = Number(n.unitPrice) || 0;
    if (oq !== nq) qtyChanged += toUsd((nq - oq) * np, n.currency, currentRate);
    if (op !== np) priceChanged += toUsd(oq * (np - op), n.currency, currentRate);
  }
  for (const [k, o] of bMap.entries()) {
    if (!tMap.has(k)) removed += toUsd((Number(o.qty) || 0) * (Number(o.unitPrice) || 0), o.currency, currentRate);
  }

  const buckets = [
    { key: 'added', value: fromUsd(added, displayCurrency, currentRate) },
    { key: 'removed', value: -fromUsd(removed, displayCurrency, currentRate) },
    { key: 'qtyChanged', value: fromUsd(qtyChanged, displayCurrency, currentRate) },
    { key: 'priceChanged', value: fromUsd(priceChanged, displayCurrency, currentRate) },
  ];
  const netDelta = buckets.reduce((s, b) => s + b.value, 0);
  return { buckets, netDelta };
};

export const bomTimelineKey = bomKey;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/utils/__tests__/BOMCostCompare.test.js`
Expected: PASS (all tests green)

- [ ] **Step 5: Commit**

```bash
git add src/utils/BOMCostCompare.js src/utils/__tests__/BOMCostCompare.test.js
git commit -m "feat: add BOM multi-compare cost timeline utilities"
```

### Task 2: Expand BOM Management Selection + Compare Payload (TDD)

**Files:**
- Modify: `src/pages/BOMManagement.jsx`
- Modify: `src/pages/__tests__/BOMManagement.retry.test.jsx`
- Create: `src/pages/__tests__/BOMManagement.multiCompare.test.jsx`

- [ ] **Step 1: Write failing multi-compare page test**

```jsx
// src/pages/__tests__/BOMManagement.multiCompare.test.jsx
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import BOMManagement from '../BOMManagement';
import { LanguageProvider } from '../../context/LanguageContext';

const getAll = vi.fn().mockResolvedValue([
  { id: 'BOM-A', version: 'V1', topPartNo: 'A', description: '', items: [] },
  { id: 'BOM-A', version: 'V2', topPartNo: 'A', description: '', items: [] },
  { id: 'BOM-B', version: 'V1', topPartNo: 'B', description: '', items: [] },
]);
const getById = vi.fn((id) => Promise.resolve({ id, version: id.includes('B') ? 'V1' : (id.endsWith('2') ? 'V2' : 'V1'), items: [] }));

vi.mock('../../services/BOMService', () => ({ BOMService: { getAll, getById } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'admin', permissions: { canManageBOM: true, canViewPrices: true } } }) }));
vi.mock('../../services/MaterialService', () => ({ MaterialService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('../../services/CurrencyService', () => ({ CurrencyService: { getCurrentRate: () => ({ rate: 150 }), convert: (v) => Number(v) || 0, formatPrice: (v) => String(v), getSymbol: () => '$' } }));
vi.mock('../../services/AuditService', () => ({ AuditService: { logAction: vi.fn() } }));
vi.mock('../../services/RoleService', () => ({ RoleService: {} }));

it('shows compare action when selecting 2+ BOMs', async () => {
  render(<MemoryRouter><LanguageProvider initialLanguage="en"><BOMManagement /></LanguageProvider></MemoryRouter>);
  const checks = await screen.findAllByRole('checkbox');
  fireEvent.click(checks[1]);
  fireEvent.click(checks[2]);
  expect(screen.getByRole('button', { name: /compare/i })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/pages/__tests__/BOMManagement.multiCompare.test.jsx`
Expected: FAIL on current `selectedBomIds.length === 2` coupling / modal payload mismatch.

- [ ] **Step 3: Implement BOMManagement compare payload changes**

```jsx
// in BOMManagement.jsx
import { sortBomsForTimeline, resolveBaselineAndDefaultTarget } from '../utils/BOMCostCompare';

const [compareBoms, setCompareBoms] = useState({ list: [], baselineId: null, targetId: null });

const openCompare = async () => {
  if (selectedBomIds.length < 2) return;
  setLoading(true);
  try {
    const loaded = (await Promise.all(selectedBomIds.map((id) => BOMService.getById(id)))).filter(Boolean);
    if (loaded.length < 2) {
      setError(t('bom.compare.needAtLeastTwo', {}, language));
      return;
    }
    const sorted = sortBomsForTimeline(loaded);
    const { baselineId, defaultTargetId } = resolveBaselineAndDefaultTarget(sorted);
    setCompareBoms({ list: sorted, baselineId, targetId: defaultTargetId });
    setShowCompareModal(true);
  } catch {
    setError(t('bom.failedLoadComparison', {}, language));
  } finally {
    setLoading(false);
  }
};

// button visibility
{selectedBomIds.length >= 2 && (
  <button onClick={openCompare} className="btn-secondary">{t('common.compare', {}, language)}</button>
)}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run src/pages/__tests__/BOMManagement.multiCompare.test.jsx src/pages/__tests__/BOMManagement.retry.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/pages/BOMManagement.jsx src/pages/__tests__/BOMManagement.multiCompare.test.jsx src/pages/__tests__/BOMManagement.retry.test.jsx
git commit -m "feat: enable multi-selection BOM compare with timeline baseline"
```

### Task 3: Upgrade BOMCompareModal to Multi-Compare + Target Switch

**Files:**
- Modify: `src/components/BOMCompareModal.jsx`
- Modify: `src/pages/BOMManagement.jsx`
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`

- [ ] **Step 1: Write failing modal behavior test**

```jsx
// src/components/__tests__/BOMCompareModal.multi.test.jsx
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { it, expect } from 'vitest';
import BOMCompareModal from '../BOMCompareModal';
import { LanguageProvider } from '../../context/LanguageContext';

it('keeps baseline fixed and allows target switching', () => {
  const boms = [
    { id: 'BOM-A', version: 'V1', items: [] },
    { id: 'BOM-A', version: 'V2', items: [] },
    { id: 'BOM-A', version: 'V3', items: [] },
  ];
  render(<LanguageProvider initialLanguage="en"><BOMCompareModal boms={boms} baselineId="BOM-A::V1" initialTargetId="BOM-A::V3" currentRate={150} displayCurrency="USD" onClose={() => {}} /></LanguageProvider>);
  expect(screen.getByText(/Baseline/i)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Target Version/i), { target: { value: 'BOM-A::V2' } });
  expect(screen.getByDisplayValue('BOM-A V2')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/__tests__/BOMCompareModal.multi.test.jsx`
Expected: FAIL because modal still expects `bomA/bomB` props.

- [ ] **Step 3: Implement prop/state migration**

```jsx
// BOMCompareModal signature
export default function BOMCompareModal({ boms = [], baselineId, initialTargetId, onClose, currentRate, displayCurrency }) {
  const [targetId, setTargetId] = useState(initialTargetId);
  const sorted = useMemo(() => sortBomsForTimeline(boms), [boms]);
  const baselineBom = useMemo(() => sorted.find((b) => bomTimelineKey(b) === baselineId) || sorted[0], [sorted, baselineId]);
  const targetBom = useMemo(() => sorted.find((b) => bomTimelineKey(b) === targetId) || sorted[sorted.length - 1], [sorted, targetId]);
  const comparisonResults = useMemo(() => BOMComparer.compare(baselineBom, targetBom), [baselineBom, targetBom]);

  if (!baselineBom || !targetBom) return null;

  return (
    <>
      <label htmlFor="compare-target">{t('bom.compare.targetVersion', {}, language)}</label>
      <select id="compare-target" value={bomTimelineKey(targetBom)} onChange={(e) => setTargetId(e.target.value)}>
        {sorted.map((bom) => <option key={bomTimelineKey(bom)} value={bomTimelineKey(bom)}>{`${bom.id} ${bom.version}`}</option>)}
      </select>
      {/* keep existing diff table, swap bomA/bomB references -> baselineBom/targetBom */}
    </>
  );
}
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run src/components/__tests__/BOMCompareModal.multi.test.jsx src/pages/__tests__/BOMManagement.multiCompare.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/BOMCompareModal.jsx src/pages/BOMManagement.jsx src/components/__tests__/BOMCompareModal.multi.test.jsx src/i18n/locales/en/common.json src/i18n/locales/zh-TW/common.json src/i18n/locales/ja/common.json
git commit -m "feat: support baseline-fixed target-switch multi BOM compare"
```

### Task 4: Add Cost Trend + Waterfall Visual Block in Compare Modal

**Files:**
- Modify: `src/components/BOMCompareModal.jsx`
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`

- [ ] **Step 1: Write failing visual/kpi test**

```jsx
// extend BOMCompareModal.multi.test.jsx
it('renders cost trend and waterfall sections', () => {
  // same render...
  expect(screen.getByText(/Cost Trend/i)).toBeInTheDocument();
  expect(screen.getByText(/Cost Waterfall/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/__tests__/BOMCompareModal.multi.test.jsx`
Expected: FAIL (labels/sections not rendered)

- [ ] **Step 3: Implement chart blocks with responsive sizing**

```jsx
// in BOMCompareModal.jsx
const trendSeries = useMemo(() => buildCostTrendSeries(sorted, currentRate, displayCurrency), [sorted, currentRate, displayCurrency]);
const waterfall = useMemo(() => buildWaterfallBuckets(baselineBom, targetBom, currentRate, displayCurrency), [baselineBom, targetBom, currentRate, displayCurrency]);

<div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-primary)' }}>
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '0.75rem', minHeight: '260px' }}>
    <div className="glass-card" style={{ padding: '0.75rem' }}>
      <h4>{t('bom.compare.costTrend', {}, language)}</h4>
      {/* lightweight SVG polyline line chart from trendSeries */}
    </div>
    <div className="glass-card" style={{ padding: '0.75rem' }}>
      <h4>{t('bom.compare.costWaterfall', {}, language)}</h4>
      {/* stacked vertical bars from waterfall.buckets + net */}
    </div>
  </div>
</div>
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npx vitest run src/components/__tests__/BOMCompareModal.multi.test.jsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/BOMCompareModal.jsx src/components/__tests__/BOMCompareModal.multi.test.jsx src/i18n/locales/en/common.json src/i18n/locales/zh-TW/common.json src/i18n/locales/ja/common.json
git commit -m "feat: add BOM cost trend and waterfall to compare modal"
```

### Task 5: Full Regression + Objective Artifacts Update

**Files:**
- Modify: `docs/superpowers/runbooks/rfq-objective-audit-report.md` (regenerated)
- Optional Modify: `docs/superpowers/runbooks/rfq-100-feature-coverage-report.md` (if regenerated)

- [ ] **Step 1: Run focused suites**

Run:
- `npx vitest run src/utils/__tests__/BOMCostCompare.test.js`
- `npx vitest run src/components/__tests__/BOMCompareModal.multi.test.jsx`
- `npx vitest run src/pages/__tests__/BOMManagement.multiCompare.test.jsx src/pages/__tests__/BOMManagement.retry.test.jsx`
Expected: PASS

- [ ] **Step 2: Run full suite**

Run: `npm run test:all`
Expected: PASS all files

- [ ] **Step 3: Regenerate objective audit**

Run: `npm run report:objective`
Expected: objective report generated with PASS rows

- [ ] **Step 4: Verify no runtime artifact pollution before commit**

Run:
- `git status --short`
- Ensure `data/*.json`, `data/backups/*`, `.tmp/*` are not staged for feature commit.

- [ ] **Step 5: Commit**

```bash
git add src/components/BOMCompareModal.jsx src/pages/BOMManagement.jsx src/utils/BOMCostCompare.js src/utils/__tests__/BOMCostCompare.test.js src/components/__tests__/BOMCompareModal.multi.test.jsx src/pages/__tests__/BOMManagement.multiCompare.test.jsx src/i18n/locales/en/common.json src/i18n/locales/zh-TW/common.json src/i18n/locales/ja/common.json docs/superpowers/runbooks/rfq-objective-audit-report.md
git commit -m "feat: multi-BOM compare with baseline timeline and cost visual analytics"
```

## Self-Review Checklist
- Spec coverage: all major requirements mapped (2+ selection, earliest baseline, target switch, line + waterfall, modal size constraints, tests).
- Placeholder scan: no TBD/TODO placeholders remain.
- Type/signature consistency: `BOMCompareModal` props and utility function names are consistent across tasks.

