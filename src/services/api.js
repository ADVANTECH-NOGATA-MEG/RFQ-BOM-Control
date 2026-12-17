const BASE = (
  import.meta.env?.VITE_API_BASE_URL
  || (typeof process !== 'undefined' ? process.env?.VITE_API_BASE_URL : undefined)
  // Production build is served by the API server itself, so use the page's own origin.
  || (import.meta.env?.PROD && typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3001')
).replace(/\/$/, '');
const BASE_FALLBACKS = (import.meta.env?.PROD ? [BASE] : [
  BASE,
  'http://127.0.0.1:3001',
  'http://127.0.0.1:3000',
]).filter((v, i, arr) => arr.indexOf(v) === i);
const DEFAULT_TIMEOUT_MS = 4500;
const DEFAULT_GET_RETRIES = 2;

const shouldTryNextBase = (err) => {
  const msg = String(err?.message || '');
  if (msg.includes('Request timeout')) return true;
  if (msg.includes('Failed to fetch')) return true;
  if (msg.includes('fetch failed')) return true;
  if (msg.includes('NetworkError')) return true;
  if (msg.includes('API 404')) return true;
  if (msg.includes('API 502') || msg.includes('API 503') || msg.includes('API 504')) return true;
  return false;
};

async function requestOnce(base, method, path, body, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
    signal: controller.signal,
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  try {
    const res = await fetch(`${base}${path}`, opts);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let msg = `API ${res.status}`;
      try { msg = JSON.parse(text)?.error || msg; } catch { /* noop */ }
      const httpError = new Error(`${msg} @ ${base}`);
      httpError.status = res.status;
      throw httpError;
    }
    if (res.status === 204) return null;
    return res.json();
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function request(method, path, body, options = {}) {
  const retries = method === 'GET' ? (options.retries ?? DEFAULT_GET_RETRIES) : 0;
  let lastError;
  for (const base of BASE_FALLBACKS) {
    for (let i = 0; i <= retries; i += 1) {
      try {
        return await requestOnce(base, method, path, body, options);
      } catch (err) {
        lastError = err;
        if (i < retries) continue;
      }
    }
    if (!shouldTryNextBase(lastError)) break;
  }
  if (!lastError) {
    throw new Error('Unknown API error');
  }
  if (BASE_FALLBACKS.length > 1 && !String(lastError.message || '').includes('Bases tried:')) {
    const wrapped = new Error(`${lastError.message}. Bases tried: ${BASE_FALLBACKS.join(', ')}`);
    wrapped.status = lastError.status;
    throw wrapped;
  }
  throw lastError;
}

export const api = {
  get: (path, options) => request('GET', path, undefined, options),
  post: (path, body, options) => request('POST', path, body, options),
  del: (path, options) => request('DELETE', path, undefined, options),

  rfqIntake: {
    validate: (payload) => request('POST', '/api/rfq-intake/validate', payload),
    detectDuplicate: (payload) => request('POST', '/api/rfq-intake/detect-duplicate', payload),
    getNextId: () => request('GET', '/api/rfq-intake/next-id'),
    emailParse: (payload) => request('POST', '/api/rfq-intake/email-parse', payload),
    attachmentVault: (payload) => request('POST', '/api/rfq-intake/attachment-vault', payload),
    batchImportSimulate: (payload) => request('POST', '/api/rfq-intake/batch-import-simulate', payload),
  },

  pricing: {
    simulate: (payload) => request('POST', '/api/pricing/simulate', payload),
    nreCalculate: (payload) => request('POST', '/api/pricing/nre-calculate', payload),
    moqTier: (payload) => request('POST', '/api/pricing/moq-tier', payload),
    riskCoefficient: (payload) => request('POST', '/api/pricing/risk-coefficient', payload),
    summary: () => request('GET', '/api/pricing/summary'),
  },

  customerInteractions: {
    list: () => request('GET', '/api/customer-interactions'),
    create: (payload) => request('POST', '/api/customer-interactions', payload),
    nextBestAction: (payload) => request('POST', '/api/customer-interactions/next-best-action', payload),
    followupSchedule: (payload) => request('POST', '/api/customer-interactions/followup-schedule', payload),
    counterOffer: (payload) => request('POST', '/api/customer-interactions/counter-offer', payload),
    trackOpenClick: (payload) => request('POST', '/api/customer-interactions/track-open-click', payload),
    summary: () => request('GET', '/api/customer-interactions/summary'),
  },

  compliance: {
    anomalyCheck: (payload) => request('POST', '/api/compliance/anomaly-check', payload),
    mutationGuard: (payload) => request('POST', '/api/compliance/mutation-guard', payload),
    summary: () => request('GET', '/api/compliance/summary'),
    internalControlReport: () => request('GET', '/api/compliance/internal-control-report'),
  },

  ops: {
    healthSnapshot: () => request('GET', '/api/ops/health-snapshot'),
    e2eTimeline: (payload) => request('POST', '/api/ops/e2e-timeline', payload),
    retryCompensationCheck: (payload) => request('POST', '/api/ops/retry-compensation-check', payload),
    uatSandboxStatus: () => request('GET', '/api/ops/uat-sandbox-status'),
    summary: () => request('GET', '/api/ops/summary'),
  },

  backup: {
    status: () => request('GET', '/api/backup/status'),
    trigger: () => request('POST', '/api/backup/trigger', {}),
  },

  integration: {
    drySync: (payload) => request('POST', '/api/integration/dry-sync', payload),
    crmSync: (payload) => request('POST', '/api/integration/crm-sync', payload),
    erpSync: (payload) => request('POST', '/api/integration/erp-sync', payload),
    quoteToSo: (payload) => request('POST', '/api/integration/quote-to-so', payload),
    biExport: (payload) => request('POST', '/api/integration/bi-export', payload),
  },

  quote: {
    preview: (payload) => request('POST', '/api/quote/preview', payload),
    validityCheck: (payload) => request('POST', '/api/quote/validity-check', payload),
    approvalLockCheck: (payload) => request('POST', '/api/quote/approval-lock-check', payload),
    secureExportWatermark: (payload) => request('POST', '/api/quote/secure-export-watermark', payload),
    retentionPolicyCheck: (payload) => request('POST', '/api/quote/retention-policy-check', payload),
    customerViewRules: (payload) => request('POST', '/api/quote/customer-view-rules', payload),
  },

  analytics: {
    overview: () => request('GET', '/api/analytics/overview'),
    risk: () => request('GET', '/api/analytics/risk'),
    quality: () => request('GET', '/api/analytics/quality'),
  },

  workflow: {
    allowedTransitions: (payload) => request('POST', '/api/workflow/allowed-transitions', payload),
    escalationCheck: (payload) => request('POST', '/api/workflow/escalation-check', payload),
    approvalMatrix: (payload) => request('POST', '/api/workflow/approval-matrix', payload),
    delegateApproval: (payload) => request('POST', '/api/workflow/delegate-approval', payload),
    createAuditTrail: (payload) => request('POST', '/api/workflow/audit-trail', payload),
    getAuditTrail: (query = {}) => {
      const params = new URLSearchParams();
      if (query.quoteId) params.set('quoteId', query.quoteId);
      if (query.limit !== undefined) params.set('limit', String(query.limit));
      const suffix = params.toString() ? `?${params.toString()}` : '';
      return request('GET', `/api/workflow/audit-trail${suffix}`);
    },
  },
};
