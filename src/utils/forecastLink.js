const DEFAULT_FORECAST_URL = 'http://127.0.0.1:5190/#/login';

export const FORECAST_URL = import.meta.env.VITE_FORECAST_URL || DEFAULT_FORECAST_URL;

export function openForecastSystem() {
    try {
        const popup = window.open(FORECAST_URL, '_blank', 'noopener,noreferrer');
        if (popup) return;
    } catch (error) {
        console.warn('Failed to open forecast system in new tab:', error);
    }

    window.location.href = FORECAST_URL;
}
