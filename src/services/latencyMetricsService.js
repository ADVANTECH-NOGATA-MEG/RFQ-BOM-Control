const interactionStore = new Map();

const percentile = (arr, p) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
};

export const recordInteraction = (key, ms) => {
  if (!key || !Number.isFinite(ms)) return;
  const list = interactionStore.get(key) || [];
  list.push(ms);
  if (list.length > 1000) list.shift();
  interactionStore.set(key, list);
};

export const getInteractionP95 = (key) => {
  const list = interactionStore.get(key) || [];
  return percentile(list, 95);
};

export const getInteractionSummary = () => {
  const summary = {};
  for (const [key, list] of interactionStore.entries()) {
    summary[key] = {
      count: list.length,
      p50: percentile(list, 50),
      p95: percentile(list, 95),
      max: list.length ? Math.max(...list) : 0,
    };
  }
  return summary;
};

export const getSlaSummary = ({ prefix = '', thresholdMs = 500 } = {}) => {
  const summary = getInteractionSummary();
  const entries = Object.entries(summary).filter(([key]) => (!prefix ? true : key.startsWith(prefix)));
  const total = entries.length;
  const violating = entries.filter(([, row]) => Number(row.p95 || 0) > thresholdMs).length;
  const compliant = total - violating;
  const compliancePct = total > 0 ? Math.round((compliant / total) * 100) : 100;
  const worstP95 = entries.reduce((max, [, row]) => Math.max(max, Number(row.p95 || 0)), 0);
  return {
    total,
    compliant,
    violating,
    compliancePct,
    thresholdMs,
    worstP95,
  };
};

export const resetLatencyMetrics = () => {
  interactionStore.clear();
};
