# RFQ Multi-Compare (2-5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add BOM-style compare for Quotation Management so users can compare any 2-5 selected RFQs (including cross-RFQ IDs), with first-selected RFQ fixed as baseline.

**Architecture:** Keep page-level selection in `QuotationManagement.jsx`, move compare computation into a focused `RFQComparer` utility, and render all compare UI in a new `RFQCompareModal` component. Reuse existing `CurrencyService` and existing part-key convention (`partNo`) from `QuoteVersionService`.

**Tech Stack:** React (Vite), Vitest + Testing Library, existing in-repo chart primitives used by BOM compare, i18n JSON locale files.

---

## File Structure Map

- Create: `src/services/RFQComparer.js`
- Create: `src/services/__tests__/RFQComparer.test.js`
- Create: `src/components/RFQCompareModal.jsx`
- Create: `src/components/__tests__/RFQCompareModal.multi.test.jsx`
- Modify: `src/pages/QuotationManagement.jsx`
- Modify: `src/pages/__tests__/QuotationManagement.subfeatures.test.jsx` (or add `QuotationManagement.multiCompare.test.jsx` if cleaner)
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`

---

### Task 1: Build RFQ Compare Computation Utility

**Files:**
- Create: `src/services/RFQComparer.js`
- Test: `src/services/__tests__/RFQComparer.test.js`

- [ ] **Step 1: Write failing unit tests for cost series, delta series, and diff summary**

```js
import { describe, it, expect } from 'vitest';
import { RFQComparer } from '../RFQComparer';

describe('RFQComparer', () => {
  const baseline = {
    id: 'RFQ-1', version: 'V1', displayCurrency: 'USD',
    items: [
      { partNo: 'A', qty: 1, unitPrice: 10, currency: 'USD' },
      { partNo: 'B', qty: 2, unitPrice: 5, currency: 'USD' },
    ],
  };
  const target = {
    id: 'RFQ-2', version: 'V3', displayCurrency: 'USD',
    items: [
      { partNo: 'A', qty: 1, unitPrice: 11, currency: 'USD' },
      { partNo: 'C', qty: 4, unitPrice: 1, currency: 'USD' },
    ],
  };

  it('builds cost series in selection order', () => {
    const rows = RFQComparer.buildCostSeries([baseline, target], 'USD', 150);
    expect(rows.map(r => r.key)).toEqual(['RFQ-1::V1', 'RFQ-2::V3']);
    expect(rows[0].total).toBe(20);
  });

  it('builds baseline-relative deltas', () => {
    const deltas = RFQComparer.buildDeltaSeries(baseline, [target], 'USD', 150);
    expect(deltas[0].baselineTotal).toBe(20);
    expect(typeof deltas[0].delta).toBe('number');
  });

  it('compares items by partNo and aggregates statuses', () => {
    const rows = RFQComparer.compareItems(baseline, target, 'USD', 150);
    const stats = RFQComparer.aggregateDiffStats(rows);
    expect(stats.added).toBeGreaterThanOrEqual(1);
    expect(stats.removed).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm run test -- src/services/__tests__/RFQComparer.test.js`  
Expected: FAIL with module/function not found.

- [ ] **Step 3: Implement minimal comparer utility**

```js
// src/services/RFQComparer.js
import { CurrencyService } from './CurrencyService';

const keyOf = (rfq) => `${rfq?.id || 'UNKNOWN'}::${rfq?.version || 'V1'}`;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const asItems = (rfq) => Array.isArray(rfq?.items) ? rfq.items : [];

const calcTotal = (rfq, currency, rate) => asItems(rfq).reduce((sum, item) => {
  const qty = num(item.qty);
  const unitPrice = num(item.unitPrice);
  const src = item.currency || rfq?.displayCurrency || 'USD';
  const raw = qty * unitPrice;
  return sum + CurrencyService.convert(raw, src, currency, rate);
}, 0);

export const RFQComparer = {
  buildCostSeries(rfqs = [], currency = 'USD', rate = 150) {
    return rfqs.map((rfq, idx) => ({
      key: keyOf(rfq),
      index: idx,
      id: rfq?.id,
      version: rfq?.version,
      total: Number(calcTotal(rfq, currency, rate).toFixed(4)),
    }));
  },

  buildDeltaSeries(baseline, targets = [], currency = 'USD', rate = 150) {
    const baselineTotal = Number(calcTotal(baseline, currency, rate).toFixed(4));
    return targets.map((rfq) => {
      const targetTotal = Number(calcTotal(rfq, currency, rate).toFixed(4));
      return {
        key: keyOf(rfq),
        baselineTotal,
        targetTotal,
        delta: Number((targetTotal - baselineTotal).toFixed(4)),
      };
    });
  },

  compareItems(baseline, target, currency = 'USD', rate = 150) {
    const baseMap = new Map(asItems(baseline).map(i => [String(i.partNo || '').trim(), i]));
    const targetMap = new Map(asItems(target).map(i => [String(i.partNo || '').trim(), i]));
    const keys = [...new Set([...baseMap.keys(), ...targetMap.keys()])].filter(Boolean);

    return keys.map((partNo) => {
      const b = baseMap.get(partNo);
      const t = targetMap.get(partNo);
      if (!b) return { partNo, status: 'added', baseline: null, target: t };
      if (!t) return { partNo, status: 'removed', baseline: b, target: null };

      const bQty = num(b.qty), tQty = num(t.qty);
      const bPrice = CurrencyService.convert(num(b.unitPrice), b.currency || 'USD', currency, rate);
      const tPrice = CurrencyService.convert(num(t.unitPrice), t.currency || 'USD', currency, rate);
      const modified = bQty !== tQty || Number(bPrice.toFixed(4)) !== Number(tPrice.toFixed(4));
      return { partNo, status: modified ? 'modified' : 'unchanged', baseline: b, target: t };
    });
  },

  aggregateDiffStats(rows = []) {
    return rows.reduce((acc, row) => {
      acc[row.status] += 1;
      return acc;
    }, { added: 0, removed: 0, modified: 0, unchanged: 0 });
  },
};

export default RFQComparer;
```

- [ ] **Step 4: Run tests to verify pass**

Run: `npm run test -- src/services/__tests__/RFQComparer.test.js`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/RFQComparer.js src/services/__tests__/RFQComparer.test.js
git commit -m "feat: add RFQ comparer utility for multi-compare"
```

---

### Task 2: Build RFQ Compare Modal UI

**Files:**
- Create: `src/components/RFQCompareModal.jsx`
- Test: `src/components/__tests__/RFQCompareModal.multi.test.jsx`

- [ ] **Step 1: Write failing component test for baseline/target render and switch**

```jsx
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import RFQCompareModal from '../RFQCompareModal';

describe('RFQCompareModal', () => {
  const rfqs = [
    { id: 'RFQ-1', version: 'V1', items: [{ partNo: 'A', qty: 1, unitPrice: 1, currency: 'USD' }] },
    { id: 'RFQ-2', version: 'V2', items: [{ partNo: 'A', qty: 2, unitPrice: 1, currency: 'USD' }] },
    { id: 'RFQ-3', version: 'V5', items: [{ partNo: 'B', qty: 1, unitPrice: 1, currency: 'USD' }] },
  ];

  it('shows baseline and allows target switching', async () => {
    render(<RFQCompareModal rfqs={rfqs} baselineKey="RFQ-1::V1" displayCurrency="USD" currentRate={150} onClose={() => {}} />);
    expect(screen.getByText(/RFQ-1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /RFQ-3 V5/i }));
    expect(screen.getByText(/modified|added|removed|unchanged/i)).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm run test -- src/components/__tests__/RFQCompareModal.multi.test.jsx`  
Expected: FAIL with component not found.

- [ ] **Step 3: Implement modal with BOM-style sections**

```jsx
// src/components/RFQCompareModal.jsx
import { useMemo, useState } from 'react';
import { X, ArrowRightLeft } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { CurrencyService } from '../services/CurrencyService';
import { RFQComparer } from '../services/RFQComparer';

export default function RFQCompareModal({ rfqs = [], baselineKey, displayCurrency = 'USD', currentRate = 150, onClose }) {
  const { language } = useLanguage();
  const [targetKey, setTargetKey] = useState(() => (rfqs.find(r => `${r.id}::${r.version}` !== baselineKey) ? `${rfqs.find(r => `${r.id}::${r.version}` !== baselineKey).id}::${rfqs.find(r => `${r.id}::${r.version}` !== baselineKey).version}` : baselineKey));

  const baseline = useMemo(() => rfqs.find(r => `${r.id}::${r.version}` === baselineKey) || rfqs[0], [rfqs, baselineKey]);
  const targets = useMemo(() => rfqs.filter(r => `${r.id}::${r.version}` !== `${baseline?.id}::${baseline?.version}`), [rfqs, baseline]);
  const activeTarget = useMemo(() => targets.find(r => `${r.id}::${r.version}` === targetKey) || targets[0], [targets, targetKey]);

  const trend = useMemo(() => RFQComparer.buildCostSeries(rfqs, displayCurrency, currentRate), [rfqs, displayCurrency, currentRate]);
  const deltas = useMemo(() => RFQComparer.buildDeltaSeries(baseline, targets, displayCurrency, currentRate), [baseline, targets, displayCurrency, currentRate]);
  const rows = useMemo(() => RFQComparer.compareItems(baseline, activeTarget, displayCurrency, currentRate), [baseline, activeTarget, displayCurrency, currentRate]);
  const stats = useMemo(() => RFQComparer.aggregateDiffStats(rows), [rows]);

  return (
    <div role="dialog" className="modal-backdrop">
      <div className="glass-card" style={{ padding: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h2><ArrowRightLeft size={18} /> {t('quotation.compare.title', {}, language)}</h2>
          <button onClick={onClose}><X size={16} /></button>
        </div>
        <div>{t('quotation.compare.baseline', {}, language)}: {baseline?.id} {baseline?.version}</div>
        <div>{t('quotation.compare.costTrend', {}, language)}: {trend.length}</div>
        <div>{t('quotation.compare.costDelta', {}, language)}: {deltas.length}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {targets.map((r) => (
            <button key={`${r.id}::${r.version}`} onClick={() => setTargetKey(`${r.id}::${r.version}`)}>
              {r.id} {r.version}
            </button>
          ))}
        </div>
        <div>{`added:${stats.added} removed:${stats.removed} modified:${stats.modified} unchanged:${stats.unchanged}`}</div>
        <div>{CurrencyService.formatPrice((deltas.find(d => d.key === `${activeTarget?.id}::${activeTarget?.version}`)?.delta) || 0, displayCurrency)}</div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify pass**

Run: `npm run test -- src/components/__tests__/RFQCompareModal.multi.test.jsx`  
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/RFQCompareModal.jsx src/components/__tests__/RFQCompareModal.multi.test.jsx
git commit -m "feat: add RFQ compare modal with baseline-target switching"
```

---

### Task 3: Wire QuotationManagement Selection + Compare Flow (2-5)

**Files:**
- Modify: `src/pages/QuotationManagement.jsx`
- Test: `src/pages/__tests__/QuotationManagement.multiCompare.test.jsx`

- [ ] **Step 1: Write failing integration test for 2-5 compare rule and baseline**

```jsx
it('shows compare button for 2-5 selected RFQs and blocks 6th', async () => {
  renderPage();
  const rowChecks = await screen.findAllByLabelText('select-rfq-row');
  fireEvent.click(rowChecks[0]);
  fireEvent.click(rowChecks[1]);
  expect(screen.getByRole('button', { name: 'Compare' })).toBeInTheDocument();
  fireEvent.click(rowChecks[2]);
  fireEvent.click(rowChecks[3]);
  fireEvent.click(rowChecks[4]);
  fireEvent.click(rowChecks[5]);
  expect(await screen.findByText(/Up to 5 RFQs can be compared/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `npm run test -- src/pages/__tests__/QuotationManagement.multiCompare.test.jsx`  
Expected: FAIL because current behavior is two-only.

- [ ] **Step 3: Replace two-only compare state with ordered compare keys and modal state**

```jsx
// in QuotationManagement.jsx
const MAX_COMPARE = 5;
const [compareKeys, setCompareKeys] = useState([]);
const [showCompareModal, setShowCompareModal] = useState(false);

const toggleCompare = (rfq) => {
  const key = `${rfq.id}::${rfq.version}`;
  setCompareKeys((prev) => {
    if (prev.includes(key)) return prev.filter((k) => k !== key);
    if (prev.length >= MAX_COMPARE) {
      setStatusActionType('error');
      setStatusActionMessage(t('quotation.compare.maxFive', {}, language));
      setTimeout(() => setStatusActionMessage(''), 3000);
      return prev;
    }
    return [...prev, key];
  });
};

const compareRfqs = useMemo(() => compareKeys
  .map((k) => rfqs.find((r) => `${r.id}::${r.version}` === k))
  .filter(Boolean), [compareKeys, rfqs]);

const baselineKey = compareKeys[0] || null;
```

And in render:

```jsx
{compareRfqs.length >= 2 && (
  <button onClick={() => setShowCompareModal(true)} className="btn-primary">
    <ArrowRightLeft size={16} /> {t('common.compare', {}, language)}
  </button>
)}

{showCompareModal && compareRfqs.length >= 2 && (
  <RFQCompareModal
    rfqs={compareRfqs}
    baselineKey={baselineKey}
    displayCurrency={compareCurrency}
    currentRate={compareRate}
    onClose={() => setShowCompareModal(false)}
  />
)}
```

- [ ] **Step 4: Remove/retire old `comparison` two-item block safely**

```jsx
// remove old states:
// const [comparison, setComparison] = useState(null);
// const handleCompare = () => { ... two-item diff ... }
// old comparison panel JSX
```

- [ ] **Step 5: Run page tests**

Run: `npm run test -- src/pages/__tests__/QuotationManagement.multiCompare.test.jsx src/pages/__tests__/QuotationManagement.subfeatures.test.jsx`  
Expected: PASS, no regression in subfeature panel.

- [ ] **Step 6: Commit**

```bash
git add src/pages/QuotationManagement.jsx src/pages/__tests__/QuotationManagement.multiCompare.test.jsx
git commit -m "feat: enable RFQ multi-compare (2-5) with fixed baseline"
```

---

### Task 4: i18n, Regression, and Final Verification

**Files:**
- Modify: `src/i18n/locales/en/common.json`
- Modify: `src/i18n/locales/zh-TW/common.json`
- Modify: `src/i18n/locales/ja/common.json`

- [ ] **Step 1: Add compare translation keys**

```json
"quotation": {
  "compare": {
    "title": "RFQ Compare",
    "baseline": "Baseline",
    "costTrend": "Cost Trend",
    "costDelta": "Cost Delta",
    "maxFive": "Up to 5 RFQs can be compared"
  }
}
```

Add equivalent values in `zh-TW` and `ja`.

- [ ] **Step 2: Validate i18n completeness**

Run: `node scripts/check_i18n_completeness.mjs`  
Expected: `i18n completeness: OK`.

- [ ] **Step 3: Run targeted regression suite**

Run:
```bash
npm run test -- src/services/__tests__/RFQComparer.test.js \
  src/components/__tests__/RFQCompareModal.multi.test.jsx \
  src/pages/__tests__/QuotationManagement.multiCompare.test.jsx \
  src/pages/__tests__/BOMManagement.multiCompare.test.jsx \
  src/components/__tests__/BOMCompareModal.multi.test.jsx
```
Expected: PASS all.

- [ ] **Step 4: Commit localization/tests finalization**

```bash
git add src/i18n/locales/en/common.json src/i18n/locales/zh-TW/common.json src/i18n/locales/ja/common.json
git commit -m "chore: add RFQ multi-compare i18n keys and regression coverage"
```

---

## Self-Review Checklist

- Spec coverage:
  - 2-5 selection + cross-RFQ compare: Task 3
  - First-selected fixed baseline: Task 3 + Task 2
  - Cost trend + baseline-relative delta: Task 1 + Task 2
  - Item diff summary/detail: Task 1 + Task 2
  - Safety/no destructive compare action: Task 3 (no delete in modal)

- Placeholder scan:
  - No TODO/TBD placeholders left.

- Type consistency:
  - Key format fixed as `id::version` across service, modal, page.
  - Diff statuses fixed as `added|removed|modified|unchanged`.
