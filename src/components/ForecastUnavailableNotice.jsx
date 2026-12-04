import { useEffect, useState } from 'react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { FORECAST_UNAVAILABLE_EVENT, openForecastSystem } from '../utils/forecastLink';

// Shown instead of letting the browser land on an error page when the forecast system
// is not configured or not reachable.
export default function ForecastUnavailableNotice() {
    const { language } = useLanguage();
    const [reason, setReason] = useState(null);
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        const onUnavailable = (e) => setReason(e.detail?.reason || 'unreachable');
        window.addEventListener(FORECAST_UNAVAILABLE_EVENT, onUnavailable);
        return () => window.removeEventListener(FORECAST_UNAVAILABLE_EVENT, onUnavailable);
    }, []);

    if (!reason) return null;

    const retry = async () => {
        setRetrying(true);
        setReason(null);
        await openForecastSystem(); // re-raises the event if it still fails
        setRetrying(false);
    };

    return (
        <div role="alertdialog" aria-modal="true" aria-labelledby="forecast-unavailable-title"
            style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
            <div className="glass-card" style={{ maxWidth: '440px', width: '100%', padding: '1.5rem', background: 'var(--bg-primary, #fff)' }}>
                <h3 id="forecast-unavailable-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.1rem', marginBottom: '0.75rem' }}>
                    <AlertCircle size={20} color="#ef4444" /> {t('forecast.unavailableTitle', {}, language)}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
                    {t(reason === 'notConfigured' ? 'forecast.notConfigured' : 'forecast.unreachable', {}, language)}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-secondary" onClick={() => setReason(null)} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <X size={15} /> {t('common.close', {}, language)}
                    </button>
                    {reason !== 'notConfigured' && (
                        <button type="button" className="btn-primary" onClick={retry} disabled={retrying} autoFocus style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <RefreshCw size={15} /> {t('forecast.retry', {}, language)}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
