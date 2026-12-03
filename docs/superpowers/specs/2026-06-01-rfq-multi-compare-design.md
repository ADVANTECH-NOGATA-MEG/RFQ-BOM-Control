# RFQ Multi-Selection Compare Design (Reference BOM Compare)

Date: 2026-06-01  
Project: RFQ control system  
Status: Draft for review

## 1. Goal
Enable comparison in Quotation Management when users select 2-5 RFQs, with presentation style aligned to BOM compare page, and optimized for cost-centric decision making.

## 2. Confirmed Decisions
1. Compare scope: allow cross-RFQ-ID comparison.
2. Selection size: minimum 2, maximum 5.
3. Default analysis focus: total cost and version difference.
4. Baseline rule: fixed to the first selected RFQ.

## 3. In Scope
1. Replace current 2-item-only compare behavior in Quotation Management with 2-5 item compare flow.
2. Add RFQ compare modal with BOM-like structure.
3. Show multi-version cost trend and baseline-relative cost delta visualization.
4. Show item-level difference summary and detailed diff table.
5. Keep deletion safety unchanged: compare flow never exposes destructive delete actions.

## 4. Out of Scope
1. No backend schema/API changes.
2. No new standalone compare route/page.
3. No approval workflow redesign.
4. No batch-delete permission redesign (already admin-only and remains unchanged).

## 5. UX and Interaction Design
## 5.1 Entry and Selection Rules
1. In RFQ list, `Compare` action appears only when selected count is between 2 and 5.
2. If user attempts to select a 6th RFQ, block selection and show non-blocking notice: "Up to 5 RFQs can be compared".
3. Baseline is always the first selected entry and is displayed as locked in modal header.

## 5.2 Compare Modal Structure
1. Header:
- Title: RFQ Compare
- Baseline badge: `RFQ-ID::Version` of first selected entry
- Currency selector: USD/JPY
- Close button

2. Section A: Baseline vs Targets Summary Cards
- One baseline card + N target cards (N = selected-1)
- Each card includes RFQ ID, version, status, timestamp, total cost

3. Section B: Cost Trend (Multi-version)
- Line/column trend across selected RFQs in selection order
- Unified display currency

4. Section C: Cost Delta Translation Chart (vs baseline)
- Baseline anchor at 0
- Each target rendered as signed delta (`target total - baseline total`)
- Color coding: positive (increase), negative (decrease)

5. Section D: Diff Summary
- Added / Removed / Modified / Unchanged counts for selected target

6. Section E: Diff Detail Table
- Target switcher (dropdown or chips)
- Columns: Part key, change status, qty baseline, qty target, unit price baseline, unit price target, delta

## 5.3 Safety Language
1. In selection toolbar, clear action wording remains non-destructive (`Clear Selection`), never implying data deletion.
2. `Clear All RFQs` (if present in page-level tools) remains separated from selection compare actions.

## 6. Technical Design
## 6.1 Components
1. New: `src/components/RFQCompareModal.jsx`
2. Reuse pattern from: `src/components/BOMCompareModal.jsx`
3. Existing page integration: `src/pages/QuotationManagement.jsx`

## 6.2 Service Layer
New utility module: `src/services/RFQComparer.js`

Primary functions:
1. `buildCostSeries(rfqs, currency, rate)`
- Returns ordered series for multi-RFQ cost trend.

2. `buildDeltaSeries(baseline, targets, currency, rate)`
- Returns baseline-relative signed deltas for translation chart.

3. `compareItems(baseline, target)`
- Compares by part key (same keying convention as existing quote version compare logic).
- Emits row-level statuses: added / removed / modified / unchanged.

4. `aggregateDiffStats(rows)`
- Produces summary counters for chips and KPI display.

## 6.3 Data Flow
1. User selects RFQs in Quotation list.
2. Page state stores ordered selection list (selection order preserved).
3. Click `Compare` opens `RFQCompareModal` with:
- `rfqs`
- `baselineKey` (first selected)
- `displayCurrency`
- `currentRate`
4. Modal computes trend/delta/diff via `useMemo` + `RFQComparer` helpers.
5. User switches target in modal to inspect pairwise details vs baseline.

## 7. Error Handling and Edge Cases
1. Selection bounds:
- <2: compare action hidden/disabled
- >5: reject new selection with notice

2. Missing data:
- Missing `items` => treat as empty list
- Missing `total` => compute fallback from items if possible, else 0
- Missing currency => default USD

3. FX snapshot/rate fallback:
- Use selected compare currency and current rate
- If provided rate unavailable, fallback to `CurrencyService.getCurrentRate()`

4. Empty compare result:
- Show explicit empty state message for detail section

5. Performance:
- Use memoized calculations
- Render detail table for active target only

## 8. Testing Strategy
## 8.1 Unit Tests (`RFQComparer`)
1. Cost series generation with mixed currencies.
2. Delta series correctness against fixed baseline.
3. Item compare statuses for added/removed/modified/unchanged.
4. Aggregate counters correctness.

## 8.2 Component Tests (`RFQCompareModal`)
1. Renders baseline and all targets.
2. Renders trend and delta chart sections.
3. Target switching updates summary + detail rows.
4. Handles empty/missing data without crash.

## 8.3 Page Integration Tests (`QuotationManagement`)
1. Compare button appears only with 2-5 selections.
2. 6th selection blocked with message.
3. Compare opens modal with first-selected baseline.
4. Existing selection clear action remains non-destructive.

## 9. Rollout Plan
1. Add `RFQComparer` and tests.
2. Implement `RFQCompareModal` and tests.
3. Wire into `QuotationManagement` selection flow.
4. Deprecate or bypass old 2-item compare block in page.
5. Regression run for quotation + bom compare tests.

## 10. Risks and Mitigations
1. Risk: `QuotationManagement.jsx` is already large.
- Mitigation: isolate compare logic and UI into dedicated component/service.

2. Risk: inconsistent part-key logic across quote versions.
- Mitigation: reuse existing quote version compare keying convention from current code path.

3. Risk: chart density when selecting 5 entries on smaller screens.
- Mitigation: compact card layout + horizontal scroll for detail section + concise legends.

## 11. Success Criteria
1. Users can compare any 2-5 selected RFQs (including cross-RFQ IDs).
2. Baseline is always first-selected and clearly labeled.
3. Cost trend and baseline-relative delta are visible in compare modal.
4. Item-level diff summary/detail is available per target.
5. No destructive data action is introduced in compare flow.
