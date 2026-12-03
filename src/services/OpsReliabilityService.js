const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const OpsReliabilityService = {
  async withRetry(fn, { retries = 2, retryDelayMs = 25 } = {}) {
    let lastError;
    for (let i = 0; i <= retries; i += 1) {
      try {
        return await fn(i);
      } catch (err) {
        lastError = err;
        if (i < retries) await delay(retryDelayMs);
      }
    }
    throw lastError;
  },

  async safeRead(primaryRead, fallbackRead = null) {
    try {
      const data = await primaryRead();
      return { ok: true, source: 'primary', data, error: null };
    } catch (err) {
      if (!fallbackRead) {
        return { ok: false, source: 'none', data: null, error: err.message || String(err) };
      }
      try {
        const data = await fallbackRead();
        return { ok: true, source: 'fallback', data, error: null };
      } catch (fallbackErr) {
        return { ok: false, source: 'none', data: null, error: fallbackErr.message || String(fallbackErr) };
      }
    }
  },

  createHealthSnapshot({ apiOk = true, queueOk = true, backupOk = true, latencyP95 = 0 } = {}) {
    const score = [apiOk, queueOk, backupOk].filter(Boolean).length;
    return {
      apiOk,
      queueOk,
      backupOk,
      latencyP95,
      status: score === 3 && latencyP95 <= 500 ? 'healthy' : 'degraded',
      score,
      ts: new Date().toISOString(),
    };
  },

  shouldCompensate(partialResult = {}) {
    return !!partialResult.hasPartialWrite && !!partialResult.compensationAvailable;
  },
};

export default OpsReliabilityService;
