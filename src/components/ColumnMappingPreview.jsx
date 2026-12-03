/**
 * ColumnMappingPreview — Modal component that shows detected column mappings,
 * suggestions, and unmapped columns. Lets user accept/reject suggestions before import.
 */
import { useState } from 'react';
import { AlertCircle, Check, X, ChevronRight, Zap, HelpCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';

const overlayStyle = {
    position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
    background: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(6px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999999
};

const confidenceBadge = (level, language) => {
    const styles = {
        high:   { background: 'rgba(34,197,94,0.12)', color: '#16a34a', label: t('colmap.confidence.exact', {}, language) },
        medium: { background: 'rgba(245,158,11,0.12)', color: '#d97706', label: t('colmap.confidence.partial', {}, language) },
        low:    { background: 'rgba(239,68,68,0.12)', color: '#ef4444', label: t('colmap.confidence.fuzzy', {}, language) },
    };
    const s = styles[level] || styles.low;
    return (
        <span style={{
            fontSize: '0.65rem', fontWeight: '700', padding: '0.15rem 0.4rem',
            borderRadius: '4px', background: s.background, color: s.color,
            display: 'inline-flex', alignItems: 'center', gap: '0.2rem'
        }}>
            {s.label}
        </span>
    );
};

export default function ColumnMappingPreview({
    headers,        // string[] — raw column headers from file
    mapping,         // { fieldKey: headerIndex }
    suggestions,     // [{ headerIndex, headerName, suggestedField, suggestedLabel, confidence, reason }]
    unmapped,        // [{ headerIndex, headerName }]
    fieldDefs,       // field definitions used
    rowCount,        // number of data rows
    fileName,        // source file name
    onConfirm,       // (finalMapping) => void — proceed with import
    onCancel,        // () => void
}) {
    const { language } = useLanguage();

    // Track which suggestions user has accepted
    const [accepted, setAccepted] = useState(new Set(suggestions.map((_, i) => i)));

    const toggleSuggestion = (idx) => {
        setAccepted(prev => {
            const next = new Set(prev);
            next.has(idx) ? next.delete(idx) : next.add(idx);
            return next;
        });
    };

    const handleConfirm = () => {
        // Build final mapping by merging base mapping + accepted suggestions
        const final = { ...mapping };
        suggestions.forEach((s, i) => {
            if (accepted.has(i)) {
                final[s.suggestedField] = s.headerIndex;
            }
        });
        onConfirm(final);
    };

    const acceptAll = () => setAccepted(new Set(suggestions.map((_, i) => i)));
    const rejectAll = () => setAccepted(new Set());

    // Build display list for confirmed mappings
    const confirmedEntries = Object.entries(mapping).map(([fieldKey, headerIdx]) => {
        const fieldDef = fieldDefs.find(f => f.key === fieldKey);
        return { fieldKey, fieldLabel: fieldDef?.label || fieldKey, headerName: headers[headerIdx], confidence: 'high' };
    });

    return (
        <div style={overlayStyle} onClick={onCancel}>
            <div className="glass-card" style={{
                padding: '2rem', maxWidth: '720px', width: '92%', maxHeight: '85vh',
                overflow: 'auto', animation: 'fadeIn 0.2s ease'
            }} onClick={e => e.stopPropagation()}>

                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Zap size={20} color="var(--accent)" /> {t('colmap.title', {}, language)}
                    </h3>
                    <button onClick={onCancel} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}>
                        <X size={20} />
                    </button>
                </div>

                {/* File Info */}
                <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem' }}>
                    <div style={{ flex: 1, padding: '0.75rem', background: 'rgba(59,130,246,0.08)', borderRadius: 'var(--radius)', fontSize: '0.82rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{t('colmap.file', {}, language)} </span>
                        <strong>{fileName}</strong>
                    </div>
                    <div style={{ padding: '0.75rem', background: 'rgba(59,130,246,0.08)', borderRadius: 'var(--radius)', fontSize: '0.82rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{t('colmap.rows', {}, language)} </span>
                        <strong>{rowCount.toLocaleString()}</strong>
                    </div>
                    <div style={{ padding: '0.75rem', background: 'rgba(59,130,246,0.08)', borderRadius: 'var(--radius)', fontSize: '0.82rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>{t('colmap.columns', {}, language)} </span>
                        <strong>{headers.length}</strong>
                    </div>
                </div>

                {/* Confirmed mappings */}
                {confirmedEntries.length > 0 && (
                    <div style={{ marginBottom: '1.25rem' }}>
                        <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: '#16a34a', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
                            {t('colmap.autoDetected', { count: confirmedEntries.length }, language)}
                        </p>
                        <div style={{
                            display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                            gap: '0.4rem', padding: '0.75rem', background: 'rgba(34,197,94,0.04)',
                            borderRadius: 'var(--radius)', border: '1px solid rgba(34,197,94,0.15)'
                        }}>
                            {confirmedEntries.map((entry, i) => (
                                <div key={i} style={{
                                    display: 'flex', alignItems: 'center', gap: '0.3rem',
                                    fontSize: '0.78rem', padding: '0.3rem 0.5rem',
                                    background: 'white', borderRadius: '4px',
                                    border: '1px solid rgba(34,197,94,0.2)'
                                }}>
                                    <span style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.72rem' }}>{entry.headerName}</span>
                                    <ChevronRight size={12} color="var(--text-muted)" />
                                    <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{entry.fieldLabel}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Suggestions requiring user review */}
                {suggestions.length > 0 && (
                    <div style={{ marginBottom: '1.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: '#d97706', letterSpacing: '0.05em' }}>
                                {t('colmap.suggestions', { count: suggestions.length }, language)}
                            </p>
                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                                <button onClick={acceptAll} style={{
                                    fontSize: '0.7rem', padding: '0.2rem 0.5rem', background: 'rgba(34,197,94,0.12)',
                                    color: '#16a34a', border: '1px solid rgba(34,197,94,0.3)', borderRadius: '4px', cursor: 'pointer', fontWeight: '600'
                                }}>{t('colmap.acceptAll', {}, language)}</button>
                                <button onClick={rejectAll} style={{
                                    fontSize: '0.7rem', padding: '0.2rem 0.5rem', background: 'rgba(239,68,68,0.08)',
                                    color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '4px', cursor: 'pointer', fontWeight: '600'
                                }}>{t('colmap.rejectAll', {}, language)}</button>
                            </div>
                        </div>
                        <div style={{
                            borderRadius: 'var(--radius)', border: '1px solid rgba(245,158,11,0.25)',
                            overflow: 'hidden'
                        }}>
                            {suggestions.map((s, i) => {
                                const isAccepted = accepted.has(i);
                                return (
                                    <div key={i} style={{
                                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                                        padding: '0.55rem 0.75rem', fontSize: '0.82rem',
                                        background: isAccepted ? 'rgba(34,197,94,0.04)' : 'rgba(245,158,11,0.04)',
                                        borderBottom: i < suggestions.length - 1 ? '1px solid var(--glass-border)' : 'none',
                                        transition: 'background 0.15s'
                                    }}>
                                        <button onClick={() => toggleSuggestion(i)} style={{
                                            width: '22px', height: '22px', borderRadius: '4px', flexShrink: 0,
                                            border: isAccepted ? '2px solid #16a34a' : '2px solid var(--glass-border)',
                                            background: isAccepted ? 'rgba(34,197,94,0.15)' : 'white',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                                        }}>
                                            {isAccepted && <Check size={13} color="#16a34a" strokeWidth={3} />}
                                        </button>
                                        <span style={{ fontFamily: 'monospace', fontSize: '0.78rem', color: 'var(--text-secondary)', minWidth: '120px' }}>
                                            "{s.headerName}"
                                        </span>
                                        <ChevronRight size={14} color="var(--text-muted)" />
                                        <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{s.suggestedLabel}</span>
                                        {confidenceBadge(s.confidence, language)}
                                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>{s.reason}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Unmapped columns */}
                {unmapped.length > 0 && (
                    <div style={{ marginBottom: '1.25rem' }}>
                        <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.05em', marginBottom: '0.5rem' }}>
                            <HelpCircle size={12} style={{ verticalAlign: 'middle', marginRight: '0.25rem' }} />
                            {t('colmap.unmapped', { count: unmapped.length }, language)}
                        </p>
                        <div style={{
                            display: 'flex', flexWrap: 'wrap', gap: '0.35rem',
                            padding: '0.5rem', background: 'var(--secondary)', borderRadius: 'var(--radius)'
                        }}>
                            {unmapped.map((u, i) => (
                                <span key={i} style={{
                                    fontSize: '0.72rem', padding: '0.2rem 0.5rem',
                                    background: 'rgba(100,116,139,0.08)', color: 'var(--text-muted)',
                                    borderRadius: '4px', fontFamily: 'monospace'
                                }}>{u.headerName}</span>
                            ))}
                        </div>
                    </div>
                )}

                {/* No issues banner */}
                {suggestions.length === 0 && unmapped.length === 0 && (
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                        padding: '1rem', background: 'rgba(34,197,94,0.08)',
                        borderRadius: 'var(--radius)', marginBottom: '1.25rem',
                        border: '1px solid rgba(34,197,94,0.2)'
                    }}>
                        <Check size={20} color="#16a34a" />
                        <span style={{ fontSize: '0.85rem', fontWeight: '600', color: '#16a34a' }}>
                            {t('colmap.allMapped', {}, language)}
                        </span>
                    </div>
                )}

                {/* Actions */}
                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                    <button onClick={onCancel} className="btn-secondary" style={{ padding: '0.6rem 1.5rem' }}>{t('common.cancel', {}, language)}</button>
                    <button onClick={handleConfirm} className="btn-primary" style={{ padding: '0.6rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Check size={16} /> {t('colmap.confirmImport', {}, language)}
                    </button>
                </div>
            </div>
        </div>
    );
}
