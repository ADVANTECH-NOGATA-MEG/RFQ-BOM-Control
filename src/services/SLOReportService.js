import { getInteractionSummary } from './latencyMetricsService.js';
import { api } from './api.js';

const toP95 = (entry = {}) => Number(entry.p95 || entry.p95_ms || 0);

export const SLOReportService = {
  async getReport() {
    const interactions = getInteractionSummary();
    const interactionRows = Object.entries(interactions).map(([key, value]) => ({
      key,
      p95: toP95(value),
      count: Number(value.count || 0),
      pass: toP95(value) <= 500,
    }));
    const uiP95Worst = interactionRows.length ? Math.max(...interactionRows.map((r) => r.p95)) : 0;
    const uiPass = interactionRows.every((r) => r.pass);

    let apiSnapshot = null;
    try {
      const res = await api.ops.healthSnapshot();
      apiSnapshot = res?.data || res;
    } catch {
      apiSnapshot = { status: 'unknown', latencyP95: null, metrics: {} };
    }

    const apiP95Raw = Number(apiSnapshot?.latencyP95);
    const apiP95 = Number.isFinite(apiP95Raw) ? apiP95Raw : null;
    const hasApiEvidence = apiSnapshot?.status !== 'unknown' && Number.isFinite(apiP95);
    const apiPass = hasApiEvidence && (apiSnapshot?.status === 'healthy' || apiP95 <= 500);

    return {
      ui: {
        pass: uiPass,
        worstP95: uiP95Worst,
        rows: interactionRows,
      },
      api: {
        pass: apiPass,
        p95: apiP95,
        status: apiSnapshot?.status || 'unknown',
        hasEvidence: hasApiEvidence,
      },
      overallPass: uiPass && apiPass,
      generatedAt: new Date().toISOString(),
    };
  },
};

export default SLOReportService;
