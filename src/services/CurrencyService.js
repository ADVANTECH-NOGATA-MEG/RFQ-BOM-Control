/**
 * CurrencyService — Exchange rate management with BOJ monthly average USD/JPY rates.
 *
 * Stores custom rate overrides in localStorage (tiny data).
 * Pre-loaded with BOJ monthly average rates for 2024-2026.
 */

const RATES_KEY = 'rfq_exchange_rates';
const FX_LIVE_HISTORY_KEY = 'rfq_fx_live_history';
const FX_QUOTE_HISTORY_KEY = 'rfq_fx_quote_history';

// BOJ Monthly Average USD/JPY Rates (Tokyo Interbank, 17:00 JST)
// Source: Bank of Japan Time-Series Data
const BOJ_RATES = {
    '2024-01': 146.87, '2024-02': 149.72, '2024-03': 149.51,
    '2024-04': 154.62, '2024-05': 155.66, '2024-06': 157.37,
    '2024-07': 157.85, '2024-08': 146.51, '2024-09': 143.15,
    '2024-10': 149.62, '2024-11': 153.88, '2024-12': 153.14,
    '2025-01': 155.97, '2025-02': 152.35, '2025-03': 149.28,
    '2025-04': 145.52, '2025-05': 144.83, '2025-06': 144.12,
    '2025-07': 144.68, '2025-08': 146.22, '2025-09': 143.85,
    '2025-10': 148.51, '2025-11': 151.73, '2025-12': 152.89,
    '2026-01': 155.22, '2026-02': 153.48,
};

function getOverrides() {
    try {
        return JSON.parse(localStorage.getItem(RATES_KEY) || '{}');
    } catch { return {}; }
}

function saveOverrides(overrides) {
    localStorage.setItem(RATES_KEY, JSON.stringify(overrides));
}

function readJsonArray(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value : [];
    } catch { return []; }
}

function writeJsonArray(key, value) {
    localStorage.setItem(key, JSON.stringify(value.slice(0, 500)));
}

/** Get key for a given year/month: '2024-03' */
function monthKey(year, month) {
    return `${year}-${String(month).padStart(2, '0')}`;
}

export const CurrencyService = {

    CURRENCIES: ['USD', 'JPY'],

    /** Get rate for a specific month. Returns USD/JPY rate (1 USD = X JPY). */
    getRate: (year, month) => {
        const key = monthKey(year, month);
        const overrides = getOverrides();
        return overrides[key] || BOJ_RATES[key] || null;
    },

    /** Get the latest available rate */
    getCurrentRate: () => {
        const now = new Date();
        let y = now.getFullYear();
        let m = now.getMonth() + 1;

        // Try current month, then go backwards
        for (let i = 0; i < 12; i++) {
            const rate = CurrencyService.getRate(y, m);
            if (rate) return { rate, year: y, month: m, key: monthKey(y, m) };
            m--;
            if (m < 1) { m = 12; y--; }
        }

        // Fallback
        return { rate: 150.00, year: y, month: m, key: 'fallback' };
    },

    /** Fetch today's USD/JPY spot rate (best-effort). Falls back to monthly snapshot. */
    fetchTodayUsdJpyRate: async () => {
        try {
            const res = await fetch('https://open.er-api.com/v6/latest/USD');
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const payload = await res.json();
            const jpy = Number(payload?.rates?.JPY);
            if (!Number.isFinite(jpy) || jpy <= 0) throw new Error('Invalid JPY rate');
            const now = new Date();
            const snapshot = {
                rate: jpy,
                year: now.getFullYear(),
                month: now.getMonth() + 1,
                key: `${now.toISOString().slice(0, 10)}-LIVE`
            };
            CurrencyService.recordLiveRate(snapshot);
            return snapshot;
        } catch (err) {
            console.warn('[CurrencyService] fetchTodayUsdJpyRate failed, fallback to snapshot:', err?.message || err);
            const snapshot = CurrencyService.getCurrentRate();
            CurrencyService.recordLiveRate(snapshot);
            return snapshot;
        }
    },

    /** Override a monthly rate */
    setRate: (year, month, rate) => {
        const overrides = getOverrides();
        overrides[monthKey(year, month)] = Number(rate);
        saveOverrides(overrides);
    },

    /** Delete a rate override (falls back to BOJ) */
    clearOverride: (year, month) => {
        const overrides = getOverrides();
        delete overrides[monthKey(year, month)];
        saveOverrides(overrides);
    },

    /** Get all rates (BOJ + overrides merged), sorted desc */
    getAllRates: () => {
        const overrides = getOverrides();
        const merged = { ...BOJ_RATES, ...overrides };
        return Object.entries(merged)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([key, rate]) => ({
                key,
                rate: Number(rate),
                isOverride: overrides[key] !== undefined,
                bojRate: BOJ_RATES[key] || null,
            }));
    },

    /**
     * Convert an amount between currencies.
     * @param {number} amount
     * @param {string} from — 'USD' or 'JPY'
     * @param {string} to — 'USD' or 'JPY'
     * @param {number|null} rate — USD/JPY rate. If null, uses current rate.
     * @returns {number}
     */
    convert: (amount, from, to, rate = null) => {
        if (from === to || !amount) return Number(amount) || 0;
        const r = rate || CurrencyService.getCurrentRate().rate;

        if (from === 'USD' && to === 'JPY') return amount * r;
        if (from === 'JPY' && to === 'USD') return amount / r;
        return amount; // unknown currency, return as-is
    },

    /** Format a price with currency symbol */
    formatPrice: (amount, currency = 'USD') => {
        const num = Number(amount) || 0;
        if (currency === 'JPY') {
            // For JPY, we typically round to integers, but for BOM unit prices or tiny subtotals,
            // we should show decimals if they exist.
            if (num % 1 !== 0) {
                return `¥${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
            }
            return `¥${Math.round(num).toLocaleString()}`;
        }
        return `$${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },

    /** Get currency symbol */
    getSymbol: (currency) => currency === 'JPY' ? '¥' : '$',

    /** Get currency display label */
    getLabel: (currency) => currency === 'JPY' ? 'JPY (日幣)' : 'USD (美金)',

    /** Record a fetched live rate for system FX history. */
    recordLiveRate: (snapshot) => {
        if (!snapshot || !Number.isFinite(Number(snapshot.rate))) return;
        const history = readJsonArray(FX_LIVE_HISTORY_KEY);
        history.unshift({
            rate: Number(snapshot.rate),
            key: snapshot.key || null,
            recordedAt: new Date().toISOString(),
        });
        writeJsonArray(FX_LIVE_HISTORY_KEY, history);
    },

    getLiveRateHistory: () => readJsonArray(FX_LIVE_HISTORY_KEY),

    /** Record the exact USD/JPY rate used when a quotation is saved/completed. */
    recordQuoteExchangeRate: (record) => {
        if (!record || !Number.isFinite(Number(record.rate))) return;
        const history = readJsonArray(FX_QUOTE_HISTORY_KEY);
        const entry = {
            rfqId: record.rfqId || '',
            version: record.version || 'V1',
            rate: Number(record.rate),
            currency: record.currency || 'USD',
            total: Number(record.total) || 0,
            status: record.status || 'draft',
            savedBy: record.savedBy || 'Unknown',
            recordedAt: record.recordedAt || new Date().toISOString(),
            snapshotKey: record.snapshotKey || null,
        };
        const compositeKey = `${entry.rfqId}::${entry.version}`;
        const existingIndex = history.findIndex((item) => `${item.rfqId || ''}::${item.version || ''}` === compositeKey);
        if (existingIndex >= 0) history.splice(existingIndex, 1);
        history.unshift(entry);
        writeJsonArray(FX_QUOTE_HISTORY_KEY, history);
    },

    getQuoteExchangeHistory: () => readJsonArray(FX_QUOTE_HISTORY_KEY),
};
