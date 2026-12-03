# BOM Multi-Compare + Cost Visualization Design

Date: 2026-06-01
Owner: Codex
Scope: BOM Management compare workflow (`src/pages/BOMManagement.jsx`, `src/components/BOMCompareModal.jsx`)

## 1. Objective
Enhance BOM comparison so users can:
1. Compare more than two selected BOMs (cross-ID and cross-version supported).
2. Automatically use the earliest selected version as baseline.
3. View BOM total-cost trend and cost-change waterfall in the comparison modal.
4. Keep existing BOM management style and interaction model (modal-based workflow).

## 2. Current State
- Compare action only appears when exactly 2 BOMs are selected.
- Compare modal accepts only `bomA`, `bomB` and renders pairwise diff table.
- No aggregate BOM cost comparison visualizations.

## 3. Functional Requirements

### 3.1 Multi-Selection Compare
- Compare action appears when `selectedBomIds.length >= 2`.
- On click, fetch all selected BOM records (`BOMService.getById`) in parallel.
- Resolve baseline BOM automatically as earliest version among selected records.

### 3.2 Baseline Rule
- Primary sort: semantic numeric extraction from `version` (e.g., `V1 < V2 < V10`).
- Secondary sort (tie-break): `updatedAt` ascending if available.
- Tertiary sort: `id` lexical ascending.
- Baseline is first item in sorted list.

### 3.3 Compare Target Selection
- In modal, default target = latest version from sorted list.
- Provide target switcher (`select`) to switch target BOM while keeping baseline fixed.
- Table diff always renders `baseline vs selected target`.

### 3.4 BOM Cost Metrics
For each BOM:
- `totalCostBaseUSD = sum(qty * unitPrice converted to USD)`
- `totalCostDisplay = converted totalCostBaseUSD to current display currency`

### 3.5 Visualizations (in compare modal)
- `Line trend`: all selected BOMs ordered by version timeline.
  - X-axis: `id + version`
  - Y-axis: total BOM cost (display currency)
- `Waterfall`: baseline → selected target cost movement with buckets:
  - Added items impact
  - Removed items impact
  - Quantity change impact
  - Unit price change impact
  - Net total delta

### 3.6 Layout and Size
Maintain modal shell (`95vw`, `maxWidth: 1200px`, `90vh`), but restructure content:
- Header/info: ~140px
- Chart block: 260–300px
  - Desktop (`>=1280px`): 2-column (Line left, Waterfall right)
  - Narrow: stacked vertical
- KPI strip: ~64px
- Diff table: remaining height with scroll

## 4. Non-Functional Requirements
- Preserve existing visual language (glass cards, muted tones, current spacing rhythm).
- No route changes; compare remains modal-based.
- Responsive behavior for desktop/tablet.
- Avoid blocking UI; data fetch and rendering should keep interaction smooth.

## 5. Data and Component Design

### 5.1 New Derived Data Helpers
Add utility-level pure functions (new file under `src/utils/`):
- `sortBomsForTimeline(boms)`
- `resolveBaselineAndDefaultTarget(sortedBoms)`
- `calcBomTotalCost(bom, currentRate, displayCurrency)`
- `buildCostTrendSeries(sortedBoms, currentRate, displayCurrency)`
- `buildWaterfallBuckets(baseline, target, currentRate, displayCurrency)`

### 5.2 BOMManagement Changes
- `openCompare` fetches all selected BOMs and sets modal payload:
  - `compareBoms: { list, baselineId, targetId }`
- Compare button condition changes from `=== 2` to `>= 2`.

### 5.3 BOMCompareModal API Changes
Replace props:
- From: `bomA`, `bomB`
- To: `boms`, `baselineId`, `initialTargetId`, `currentRate`, `displayCurrency`, `onClose`

Modal internal state:
- `targetId` (controlled inside modal)
- `baselineBom`, `targetBom`, `sortedBoms`, `trendSeries`, `waterfallData`

## 6. Error Handling
- If any selected BOM cannot be loaded, show inline warning and compare available subset.
- If valid compare set after filtering < 2, close modal and notify user.
- If waterfall cannot compute detailed buckets, show fallback net delta card.

## 7. Testing Strategy

### 7.1 Unit Tests
- Sorting/version baseline resolution.
- Cost calculation and currency conversion path.
- Waterfall bucket correctness.

### 7.2 Component Tests
- Compare button visible when selecting 2+ BOMs.
- Modal renders line and waterfall sections.
- Switching target updates diff table and waterfall values.
- Baseline remains fixed when target changes.

### 7.3 Regression Coverage
- Existing 2-BOM flow still works as subset of multi-compare.
- Existing BOM retry and BOM service fallback tests remain green.

## 8. Rollout Plan
1. Refactor compare payload in BOMManagement.
2. Expand BOMCompareModal props and state handling.
3. Add cost helper utilities and tests.
4. Add chart UI blocks (line + waterfall) with responsive layout.
5. Update i18n keys for new labels/tooltips.
6. Run full test suite and verify no regressions.

## 9. Risks and Mitigations
- Risk: version sorting ambiguity in nonstandard labels.
  - Mitigation: explicit extraction rule + deterministic tie-breakers.
- Risk: chart crowding with many selected BOMs.
  - Mitigation: label truncation and horizontal scroll container for trend chart.
- Risk: cost discrepancy due to missing `qty`/`unitPrice`.
  - Mitigation: strict numeric fallback to `0`, plus warning badge for incomplete rows.

## 10. Acceptance Criteria
- User can select 2 or more BOMs and open compare modal.
- Baseline auto-resolves to earliest version.
- Compare modal shows both line trend and waterfall cost-change view.
- Diff table updates according to selected target version.
- Layout remains readable within compare modal dimensions on desktop/tablet.
- Tests cover new baseline logic and UI behaviors.
