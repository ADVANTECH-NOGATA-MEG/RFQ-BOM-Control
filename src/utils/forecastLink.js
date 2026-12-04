// Forecast system URL.
// Production: set VITE_FORECAST_URL at build time (deploy-windows.ps1 -ForecastUrl ...).
// Only the dev server falls back to the local forecast dev instance; a production build never
// sends users to 127.0.0.1 / localhost, which would be *their own* PC.
const DEV_FORECAST_URL = 'http://127.0.0.1:5190/#/login';
const PROBE_TIMEOUT_MS = 3000;

export const FORECAST_UNAVAILABLE_EVENT = 'forecast-unavailable';

const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i;

export function resolveForecastUrl(env = import.meta.env, pageHost = typeof window !== 'undefined' ? window.location.hostname : '') {
    const configured = String(env?.VITE_FORECAST_URL || '').trim();
    const url = configured || (env?.DEV ? DEV_FORECAST_URL : '');
    if (!url) return '';
    try {
        const host = new URL(url).hostname;
        // A loopback forecast URL only makes sense when the RFQ page itself is opened on that machine.
        if (env?.PROD && LOOPBACK.test(host) && !LOOPBACK.test(pageHost)) return '';
    } catch {
        return '';
    }
    return url;
}

export const FORECAST_URL = resolveForecastUrl();

// Resolves true if the forecast server answers at all (opaque no-cors response is enough),
// false on connection refused / DNS failure / timeout.
async function isReachable(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
    try {
        await fetch(new URL(url).origin + '/', { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
        return true;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

function reportUnavailable(reason) {
    window.dispatchEvent(new CustomEvent(FORECAST_UNAVAILABLE_EVENT, { detail: { reason, url: FORECAST_URL } }));
}

export async function openForecastSystem() {
    if (!FORECAST_URL) {
        reportUnavailable('notConfigured');
        return false;
    }
    if (!(await isReachable(FORECAST_URL))) {
        reportUnavailable('unreachable');
        return false;
    }
    try {
        // No 'noopener' feature here: with it, window.open() always returns null, which made the
        // old code think the popup was blocked and ALSO navigate the RFQ tab away.
        const popup = window.open(FORECAST_URL, '_blank');
        if (popup) {
            try { popup.opener = null; } catch { /* already cross-origin */ }
            return true;
        }
    } catch (error) {
        console.warn('Failed to open forecast system in new tab:', error);
    }
    // Popup blocked: open in the current tab instead.
    window.location.href = FORECAST_URL;
    return true;
}
