import React, { useMemo, useState } from 'react';
import { X, ArrowRight, PlusCircle, MinusCircle, Info } from 'lucide-react';
import { BOMComparer } from '../utils/BOMComparer';
import { CurrencyService } from '../services/CurrencyService';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import {
  bomTimelineKey,
  buildCostTrendSeries,
  buildWaterfallBuckets,
  sortBomsForTimeline,
} from '../utils/BOMCostCompare';

const formatCurrency = (value, currency = 'USD') => (
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(value) || 0)
);

function MiniLineChart({ data = [] }) {
  const width = 380;
  const height = 180;
  const padding = 20;
  const values = data.map((d) => d.totalCostDisplay);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const range = max - min || 1;

  const points = data.map((d, i) => {
    const x = padding + ((width - padding * 2) * i) / Math.max(1, data.length - 1);
    const y = height - padding - ((d.totalCostDisplay - min) / range) * (height - padding * 2);
    return { x, y, d };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={Math.max(width, data.length * 88)} height={height} role="img" aria-label="cost-trend-chart">
        <line x1={padding} y1={height - padding} x2={width} y2={height - padding} stroke="#d1d5db" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#d1d5db" />
        <polyline points={polyline} fill="none" stroke="#4f46e5" strokeWidth="2.5" />
        {points.map((p, idx) => (
          <g key={idx}>
            <circle cx={p.x} cy={p.y} r="4" fill="#4f46e5" />
            <text x={p.x} y={height - 4} textAnchor="middle" fontSize="10" fill="#64748b">{p.d.label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function WaterfallBars({ waterfall, displayCurrency }) {
  const maxAbs = Math.max(1, ...waterfall.buckets.map((b) => Math.abs(b.value)), Math.abs(waterfall.netDelta));
  return (
    <div style={{ display: 'grid', gap: '0.35rem' }}>
      {waterfall.buckets.map((b) => {
        const pct = (Math.abs(b.value) / maxAbs) * 100;
        const positive = b.value >= 0;
        return (
          <div key={b.key} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 110px', gap: '0.5rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{b.label}</span>
            <div style={{ height: '12px', borderRadius: '999px', background: '#e5e7eb', overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(2, pct)}%`, height: '100%', background: positive ? '#10b981' : '#ef4444' }} />
            </div>
            <span style={{ fontSize: '0.75rem', textAlign: 'right', fontWeight: 700, color: positive ? '#047857' : '#b91c1c' }}>
              {formatCurrency(b.value, displayCurrency)}
            </span>
          </div>
        );
      })}
      <div style={{ marginTop: '0.3rem', paddingTop: '0.35rem', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 700 }}>
        <span>Net Delta</span>
        <span>{formatCurrency(waterfall.netDelta, displayCurrency)}</span>
      </div>
    </div>
  );
}

export default function BOMCompareModal({ boms = [], baselineId, initialTargetId, onClose, currentRate, displayCurrency }) {
  const { language } = useLanguage();
  const sorted = useMemo(() => sortBomsForTimeline(boms), [boms]);
  const [targetId, setTargetId] = useState(initialTargetId || (sorted.length ? bomTimelineKey(sorted[sorted.length - 1]) : null));

  const baselineBom = useMemo(
    () => sorted.find((b) => bomTimelineKey(b) === baselineId) || sorted[0],
    [sorted, baselineId]
  );
  const targetBom = useMemo(
    () => sorted.find((b) => bomTimelineKey(b) === targetId) || sorted[sorted.length - 1],
    [sorted, targetId]
  );

  const trendSeries = useMemo(() => buildCostTrendSeries(sorted, currentRate, displayCurrency), [sorted, currentRate, displayCurrency]);
  const waterfall = useMemo(() => buildWaterfallBuckets(baselineBom, targetBom, currentRate, displayCurrency), [baselineBom, targetBom, currentRate, displayCurrency]);
  const versionChanges = useMemo(() => {
    if (!baselineBom) return [];
    return sorted
      .filter((bom) => bomTimelineKey(bom) !== bomTimelineKey(baselineBom))
      .map((bom) => {
        const wf = buildWaterfallBuckets(baselineBom, bom, currentRate, displayCurrency);
        const rows = BOMComparer.compare(baselineBom, bom);
        const counts = rows.reduce((acc, r) => {
          acc[r.status] += 1;
          return acc;
        }, { added: 0, removed: 0, modified: 0, unchanged: 0 });
        return {
          key: bomTimelineKey(bom),
          label: `${bom.id} ${bom.version}`,
          netDelta: wf.netDelta,
          counts,
        };
      });
  }, [baselineBom, sorted, currentRate, displayCurrency]);

  const comparisonResults = useMemo(() => {
    if (!baselineBom || !targetBom) return [];
    return BOMComparer.compare(baselineBom, targetBom);
  }, [baselineBom, targetBom]);

  const stats = useMemo(() => {
    const counts = { added: 0, removed: 0, modified: 0, unchanged: 0 };
    comparisonResults.forEach((r) => {
      counts[r.status] += 1;
    });
    return counts;
  }, [comparisonResults]);

  if (!baselineBom || !targetBom) return null;

  const getStatusColor = (status) => {
    if (status === 'added') return 'rgba(34, 197, 94, 0.12)';
    if (status === 'removed') return 'rgba(239, 68, 68, 0.12)';
    if (status === 'modified') return 'rgba(249, 115, 22, 0.16)';
    return 'rgba(148, 163, 184, 0.03)';
  };

  const getStatusIcon = (status) => {
    const theme = status === 'added'
      ? { bg: 'rgba(22, 163, 74, 0.22)', color: '#166534', prefix: '+' }
      : status === 'removed'
        ? { bg: 'rgba(220, 38, 38, 0.22)', color: '#991b1b', prefix: '-' }
        : status === 'modified'
          ? { bg: 'rgba(234, 88, 12, 0.26)', color: '#7c2d12', prefix: '~' }
          : { bg: 'rgba(148, 163, 184, 0.12)', color: '#64748b', prefix: '=' };

    const label = status === 'added'
      ? t('bom.compare.added', {}, language)
      : status === 'removed'
        ? t('bom.compare.removed', {}, language)
        : status === 'modified'
          ? t('bom.compare.modified', {}, language)
          : t('bom.compare.unchanged', {}, language);

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          padding: '0.18rem 0.45rem',
          borderRadius: 999,
          background: theme.bg,
          color: theme.color,
          fontWeight: 700,
          fontSize: '0.75rem',
          textTransform: 'uppercase',
          letterSpacing: '0.02em',
        }}
      >
        {theme.prefix} {label}
      </span>
    );
  };

  const formatPrice = (price, currency) => {
    const usdPrice = CurrencyService.convert(Number(price) || 0, currency || 'USD', 'USD', currentRate);
    const display = CurrencyService.convert(usdPrice, 'USD', displayCurrency, currentRate);
    return formatCurrency(display, displayCurrency);
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.5)', zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
    }}>
      <div style={{
        background: 'var(--secondary)', width: '95vw', maxWidth: '1200px',
        height: '90vh', display: 'flex', flexDirection: 'column',
        borderRadius: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', overflow: 'hidden'
      }} onClick={(e) => e.stopPropagation()}>

        <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)' }}>{t('bom.compare.title', {}, language)}</h2>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-primary)' }}>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', marginBottom: '0.75rem' }}>
            <label htmlFor="compare-target" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              {t('bom.compare.targetVersion', {}, language)}
            </label>
            <select
              id="compare-target"
              value={bomTimelineKey(targetBom)}
              onChange={(e) => setTargetId(e.target.value)}
              style={{ padding: '0.35rem 0.5rem', borderRadius: '6px', border: '1px solid var(--glass-border)', background: 'white' }}
            >
              {sorted.map((bom) => (
                <option key={bomTimelineKey(bom)} value={bomTimelineKey(bom)}>{`${bom.id} ${bom.version}`}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '0.75rem', minHeight: '260px' }}>
            <div style={{ padding: '0.75rem', border: '1px solid var(--glass-border)', borderRadius: '8px', background: 'white' }}>
              <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>{t('bom.compare.costTrend', {}, language)}</h4>
              <MiniLineChart data={trendSeries} />
            </div>
            <div style={{ padding: '0.75rem', border: '1px solid var(--glass-border)', borderRadius: '8px', background: 'white' }}>
              <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>{t('bom.compare.costWaterfall', {}, language)}</h4>
              <WaterfallBars waterfall={waterfall} displayCurrency={displayCurrency} />
            </div>
          </div>
        </div>

        <div style={{ padding: '0.8rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-primary)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '0.8rem' }}><strong>{t('bom.compare.baseline', {}, language)}:</strong> {baselineBom.id} {baselineBom.version}</div>
          <div style={{ fontSize: '0.8rem' }}><strong>{t('bom.compare.target', {}, language)}:</strong> {targetBom.id} {targetBom.version}</div>
          <div style={{ fontSize: '0.8rem' }}><strong>{t('bom.compare.costDelta', {}, language)}:</strong> {formatCurrency(waterfall.netDelta, displayCurrency)}</div>
        </div>

        <div style={{ padding: '0.8rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-primary)' }}>
          <h4 style={{ margin: '0 0 0.6rem', fontSize: '0.86rem' }}>Version Change Analysis</h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.55rem' }}>
            {versionChanges.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => setTargetId(v.key)}
                style={{
                  border: v.key === bomTimelineKey(targetBom) ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                  borderRadius: '8px',
                  padding: '0.55rem',
                  background: 'white',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>{v.label}</span>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: v.netDelta >= 0 ? '#047857' : '#b91c1c' }}>
                    {formatCurrency(v.netDelta, displayCurrency)}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.7rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                  <span>+{v.counts.added}</span>
                  <span>-{v.counts.removed}</span>
                  <span>~{v.counts.modified}</span>
                  <span>={v.counts.unchanged}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: '0.75rem 1.5rem', borderBottom: '1px solid var(--glass-border)', background: 'var(--bg-primary)', display: 'flex', gap: '1.25rem', fontSize: '0.82rem', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}><PlusCircle size={14} color="var(--success)" />{stats.added} {t('bom.compare.added', {}, language)}</span>
          <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}><MinusCircle size={14} color="var(--danger)" />{stats.removed} {t('bom.compare.removed', {}, language)}</span>
          <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center' }}><Info size={14} color="var(--warning-dark)" />{stats.modified} {t('bom.compare.modified', {}, language)}</span>
          <span style={{ color: 'var(--text-muted)' }}>{stats.unchanged} {t('bom.compare.unchanged', {}, language)}</span>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '0', background: 'var(--bg-primary)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--secondary)', zIndex: 10, boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
              <tr>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--glass-border)', width: '100px' }}>{t('common.status', {}, language)}</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.partKey', {}, language)}</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--glass-border)' }}>{t('common.description', {}, language)}</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'left', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.quantity', {}, language)}</th>
                <th style={{ padding: '0.75rem 1rem', textAlign: 'right', color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--glass-border)' }}>{t('bom.compare.unitPrice', { currency: displayCurrency }, language)}</th>
              </tr>
            </thead>
            <tbody>
              {comparisonResults.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    {t('bom.compare.noItems', {}, language)}
                  </td>
                </tr>
              ) : (
                comparisonResults.map((res, i) => {
                  const baseItem = res.newItem || res.oldItem;
                  const displayPartNo = baseItem.partNo || baseItem.mpn || baseItem.atjPartNo;
                  return (
                    <tr key={i} style={{ background: getStatusColor(res.status), borderBottom: '1px solid var(--glass-border)' }}>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 500 }}>{getStatusIcon(res.status)}</td>
                      <td style={{ padding: '0.75rem 1rem', fontWeight: 600, color: 'var(--text-primary)' }}>{displayPartNo}</td>
                      <td style={{ padding: '0.75rem 1rem', color: 'var(--text-secondary)' }}>
                        {res.status === 'modified' && res.diffValues.description ? (
                          <div>
                            <del style={{ color: 'var(--danger)', fontSize: '0.8em', display: 'block' }}>{res.diffValues.description.old}</del>
                            <span style={{ color: 'var(--success)' }}>{res.diffValues.description.new}</span>
                          </div>
                        ) : baseItem.description}
                      </td>
                      <td style={{ padding: '0.75rem 1rem' }}>
                        {res.status === 'modified' && res.diffValues.qty ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ color: 'var(--danger)', textDecoration: 'line-through' }}>{res.diffValues.qty.old}</span>
                            <ArrowRight size={12} color="var(--text-muted)" />
                            <span style={{ color: 'var(--success)', fontWeight: 'bold' }}>{res.diffValues.qty.new}</span>
                          </div>
                        ) : (
                          <span style={{ color: res.status === 'added' ? 'var(--success)' : (res.status === 'removed' ? 'var(--danger)' : 'var(--text-primary)') }}>
                            {baseItem.qty}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                        {res.status === 'modified' && res.diffValues.price ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: 'flex-end' }}>
                            <span style={{ color: 'var(--danger)', textDecoration: 'line-through' }}>{formatPrice(res.diffValues.price.old, res.oldItem.currency)}</span>
                            <ArrowRight size={12} color="var(--text-muted)" />
                            <span style={{ color: 'var(--success)', fontWeight: 'bold' }}>{formatPrice(res.diffValues.price.new, res.newItem.currency)}</span>
                          </div>
                        ) : (
                          <span style={{ color: res.status === 'added' ? 'var(--success)' : (res.status === 'removed' ? 'var(--danger)' : 'var(--text-primary)') }}>
                            {formatPrice(baseItem.unitPrice, baseItem.currency)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
