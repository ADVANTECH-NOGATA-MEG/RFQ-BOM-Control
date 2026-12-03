import { useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { CurrencyService } from '../services/CurrencyService';
import { RFQComparer } from '../services/RFQComparer';

const keyOf = (rfq) => `${rfq?.id || 'UNKNOWN'}::${rfq?.version || 'V1'}`;

const formatCurrency = (value, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(value) || 0);

const getStatusTheme = (status) => {
  if (status === 'added') {
    return {
      rowBg: 'rgba(34, 197, 94, 0.12)',
      chipBg: 'rgba(22, 163, 74, 0.22)',
      chipColor: '#166534',
      label: 'added',
    };
  }
  if (status === 'removed') {
    return {
      rowBg: 'rgba(239, 68, 68, 0.12)',
      chipBg: 'rgba(220, 38, 38, 0.22)',
      chipColor: '#991b1b',
      label: 'removed',
    };
  }
  if (status === 'modified') {
    return {
      rowBg: 'rgba(249, 115, 22, 0.16)',
      chipBg: 'rgba(234, 88, 12, 0.26)',
      chipColor: '#7c2d12',
      label: 'modified',
    };
  }
  return {
    rowBg: 'rgba(148, 163, 184, 0.03)',
    chipBg: 'rgba(148, 163, 184, 0.12)',
    chipColor: '#64748b',
    label: 'unchanged',
  };
};

function MiniBars({ rows = [], currency = 'USD' }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.total || 0)));
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }} aria-label="rfq-cost-trend">
      {rows.map((r) => {
        const width = Math.max(2, Math.round((Math.abs(r.total || 0) / max) * 100));
        return (
          <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 120px', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{r.id} {r.version}</span>
            <div style={{ background: '#e5e7eb', height: 10, borderRadius: 999 }}>
              <div style={{ width: `${width}%`, height: '100%', borderRadius: 999, background: '#4f46e5' }} />
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textAlign: 'right' }}>{formatCurrency(r.total, currency)}</span>
          </div>
        );
      })}
    </div>
  );
}

function DeltaBars({ rows = [], currency = 'USD' }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.delta || 0)));
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }} aria-label="rfq-cost-delta">
      {rows.map((r) => {
        const width = Math.max(2, Math.round((Math.abs(r.delta || 0) / max) * 100));
        const positive = (r.delta || 0) >= 0;
        return (
          <div key={r.key} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 120px', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{r.key}</span>
            <div style={{ background: '#e5e7eb', height: 10, borderRadius: 999 }}>
              <div style={{ width: `${width}%`, height: '100%', borderRadius: 999, background: positive ? '#10b981' : '#ef4444' }} />
            </div>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textAlign: 'right', color: positive ? '#047857' : '#b91c1c' }}>
              {formatCurrency(r.delta, currency)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function RFQCompareModal({ rfqs = [], baselineKey, displayCurrency = 'JPY', currentRate = 150, onClose }) {
  const { language } = useLanguage();
  const baseline = useMemo(() => rfqs.find((r) => keyOf(r) === baselineKey) || rfqs[0], [rfqs, baselineKey]);
  const targets = useMemo(() => rfqs.filter((r) => keyOf(r) !== keyOf(baseline)), [rfqs, baseline]);
  const [targetKey, setTargetKey] = useState(targets[0] ? keyOf(targets[0]) : null);
  const target = useMemo(() => targets.find((r) => keyOf(r) === targetKey) || targets[0] || null, [targets, targetKey]);

  const trendRows = useMemo(() => RFQComparer.buildCostSeries(rfqs, displayCurrency, currentRate), [rfqs, displayCurrency, currentRate]);
  const deltaRows = useMemo(() => RFQComparer.buildDeltaSeries(baseline, targets, displayCurrency, currentRate), [baseline, targets, displayCurrency, currentRate]);
  const detailRows = useMemo(() => RFQComparer.compareItems(baseline, target, displayCurrency, currentRate), [baseline, target, displayCurrency, currentRate]);
  const stats = useMemo(() => RFQComparer.aggregateDiffStats(detailRows), [detailRows]);

  if (!baseline || !target) return null;

  const activeDelta = deltaRows.find((row) => row.key === keyOf(target));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div role="dialog" aria-label="rfq-compare-modal" style={{ width: '95vw', maxWidth: 1200, height: '88vh', background: 'var(--secondary)', borderRadius: 10, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.2rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><ArrowRightLeft size={18} /> {t('quotation.compare.title', {}, language)}</h2>
          <button onClick={onClose} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}><X size={18} /></button>
        </div>

        <div style={{ padding: '0.8rem 1.2rem', borderBottom: '1px solid var(--glass-border)', fontSize: '0.85rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div><strong>{t('quotation.compare.baseline', {}, language)}:</strong> {baseline.id} {baseline.version}</div>
          <div><strong>{t('quotation.compare.target', {}, language)}:</strong> {target.id} {target.version}</div>
          <div><strong>{t('quotation.compare.costDelta', {}, language)}:</strong> {formatCurrency(activeDelta?.delta || 0, displayCurrency)}</div>
        </div>

        <div style={{ padding: '0.9rem 1.2rem', borderBottom: '1px solid var(--glass-border)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
          <div style={{ border: '1px solid var(--glass-border)', borderRadius: 8, padding: '0.65rem', background: 'white' }}>
            <h4 style={{ margin: '0 0 0.55rem' }}>{t('quotation.compare.costTrend', {}, language)}</h4>
            <MiniBars rows={trendRows} currency={displayCurrency} />
          </div>
          <div style={{ border: '1px solid var(--glass-border)', borderRadius: 8, padding: '0.65rem', background: 'white' }}>
            <h4 style={{ margin: '0 0 0.55rem' }}>{t('quotation.compare.costDelta', {}, language)}</h4>
            <DeltaBars rows={deltaRows} currency={displayCurrency} />
          </div>
        </div>

        <div style={{ padding: '0.8rem 1.2rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {targets.map((rfq) => {
            const key = keyOf(rfq);
            const active = key === keyOf(target);
            return (
              <button key={key} onClick={() => setTargetKey(key)} style={{ borderRadius: 8, border: active ? '1px solid var(--accent)' : '1px solid var(--glass-border)', background: 'white', padding: '0.4rem 0.6rem', cursor: 'pointer', fontWeight: 700 }}>
                {rfq.id} {rfq.version}
              </button>
            );
          })}
        </div>

        <div style={{ padding: '0.6rem 1.2rem', borderBottom: '1px solid var(--glass-border)', fontSize: '0.8rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <span>+{stats.added} {t('bom.compare.added', {}, language)}</span>
          <span>-{stats.removed} {t('bom.compare.removed', {}, language)}</span>
          <span>~{stats.modified} {t('bom.compare.modified', {}, language)}</span>
          <span>={stats.unchanged} {t('bom.compare.unchanged', {}, language)}</span>
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--secondary)' }}>
              <tr>
                <th style={{ textAlign: 'left', padding: '0.65rem', borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.partKey', {}, language)}</th>
                <th style={{ textAlign: 'left', padding: '0.65rem', borderBottom: '1px solid var(--glass-border)' }}>{t('common.status', {}, language)}</th>
                <th style={{ textAlign: 'right', padding: '0.65rem', borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.quantity', {}, language)}</th>
                <th style={{ textAlign: 'right', padding: '0.65rem', borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.unitPrice', { currency: displayCurrency }, language)}</th>
              </tr>
            </thead>
            <tbody>
              {detailRows.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: '2rem' }}>{t('bom.compare.noItems', {}, language)}</td></tr>
              )}
              {detailRows.map((row) => {
                const theme = getStatusTheme(row.status);
                const qtyBefore = Number(row?.baseline?.qty || 0);
                const qtyAfter = Number(row?.target?.qty || 0);
                const priceBefore = CurrencyService.convert(Number(row?.baseline?.unitPrice || 0), row?.baseline?.currency || 'USD', displayCurrency, currentRate);
                const priceAfter = CurrencyService.convert(Number(row?.target?.unitPrice || 0), row?.target?.currency || 'USD', displayCurrency, currentRate);
                return (
                  <tr key={`${row.partNo}-${row.status}`} style={{ borderBottom: '1px solid var(--glass-border)', background: theme.rowBg }}>
                    <td style={{ padding: '0.65rem' }}>{row.partNo}</td>
                    <td style={{ padding: '0.65rem' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '0.15rem 0.45rem',
                          borderRadius: 999,
                          background: theme.chipBg,
                          color: theme.chipColor,
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          textTransform: 'uppercase',
                          letterSpacing: '0.02em',
                        }}
                      >
                        {theme.label}
                      </span>
                    </td>
                    <td style={{ padding: '0.65rem', textAlign: 'right' }}>{qtyBefore} → {qtyAfter}</td>
                    <td style={{ padding: '0.65rem', textAlign: 'right' }}>{formatCurrency(priceBefore, displayCurrency)} → {formatCurrency(priceAfter, displayCurrency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
