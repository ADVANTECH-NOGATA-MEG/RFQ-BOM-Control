import { useState, useEffect } from 'react';
import { AuditService } from '../services/AuditService';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { getAuditActionLabel } from '../utils/auditActionLabel';
import { ClipboardList, Filter, User, Calendar, Activity, X } from 'lucide-react';

export default function AuditLog() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [logs, setLogs] = useState([]);
    const [filter, setFilter] = useState({ user: '', action: '' });
    const [showFilter, setShowFilter] = useState(false);

    useEffect(() => {
        AuditService.getLogs(filter).then(setLogs).catch(console.error);
    }, [filter]);

    const actionColors = {
        'SAVE_RFQ': { bg: 'var(--success-bg)', color: 'var(--success)' },
        'DELETE_RFQ': { bg: 'var(--danger-bg)', color: 'var(--danger)' },
        'CREATE_USER': { bg: 'var(--accent-subtle)', color: 'var(--accent)' },
        'UPDATE_USER': { bg: 'var(--warning-bg)', color: 'var(--warning)' },
        'DELETE_USER': { bg: 'var(--danger-bg)', color: 'var(--danger)' },
        'SAVE_MATERIAL': { bg: 'var(--purple-bg)', color: 'var(--purple)' },
        'DELETE_MATERIAL': { bg: 'var(--danger-bg)', color: 'var(--danger)' },
        'IMPORT_MATERIALS': { bg: 'rgba(6, 182, 212, 0.08)', color: '#0891b2' },
        'IMPORT_BOM': { bg: 'rgba(6, 182, 212, 0.08)', color: '#0891b2' },
        'PASTE_IMPORT': { bg: 'rgba(6, 182, 212, 0.08)', color: '#0891b2' },
        'EXPORT_MATERIALS': { bg: 'var(--accent-subtle)', color: 'var(--accent)' },
        'UPDATE_PRICE': { bg: 'var(--warning-bg)', color: 'var(--warning)' },
    };

    const getActionStyle = (action) => actionColors[action] || { bg: 'var(--glass-bg)', color: 'var(--text-secondary)' };
    const actionOptions = [
        'SAVE_RFQ', 'DELETE_RFQ', 'CREATE_USER', 'UPDATE_USER', 'DELETE_USER',
        'SAVE_MATERIAL', 'DELETE_MATERIAL', 'IMPORT_BOM', 'PASTE_IMPORT',
        'EXPORT_MATERIALS', 'UPDATE_PRICE'
    ];

    if (!user?.permissions?.canAccessAuditLog && user?.role !== 'admin') {
        return (
            <div className="animate-fade-in" style={{ padding: '4rem', textAlign: 'center' }}>
                <Activity size={48} color="var(--text-muted)" style={{ margin: '0 auto 1rem', opacity: 0.5 }} />
                <h2 style={{ marginBottom: '0.5rem' }}>{t('audit.accessDenied', {}, language)}</h2>
                <p style={{ color: 'var(--text-secondary)' }}>{t('audit.noPermission', {}, language)}</p>
            </div>
        );
    }

    return (
        <div className="animate-fade-in">
            <header style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <ClipboardList size={24} color="var(--accent)" /> {t('audit.title', {}, language)}
                    </h1>
                    <p style={{ color: 'var(--text-secondary)' }}>{t('audit.subtitle', {}, language)}</p>
                </div>
                <button onClick={() => setShowFilter(!showFilter)} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Filter size={18} /> {t('audit.filter', {}, language)}
                </button>
            </header>

            {/* Audit Indicators */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'var(--accent-subtle)', color: 'var(--accent)', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <Activity size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{logs.length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('audit.totalActions', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <Calendar size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>
                            {logs.filter(l => {
                                const d = new Date(l.timestamp);
                                const today = new Date();
                                return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
                            }).length}
                        </p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('audit.actionsToday', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <User size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }}>
                            {(() => {
                                const counts = {};
                                logs.forEach(l => { counts[l.user] = (counts[l.user] || 0) + 1; });
                                return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
                            })()}
                        </p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('audit.mostActiveUser', {}, language)}</p>
                    </div>
                </div>
            </div>

            {showFilter && (
                <div className="glass-card" style={{ padding: '1.5rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>{t('audit.user', {}, language)}</label>
                        <input placeholder={t('audit.filterByUser', {}, language)} value={filter.user} onChange={e => setFilter({ ...filter, user: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: '200px' }}>
                        <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.25rem', display: 'block' }}>{t('audit.action', {}, language)}</label>
                        <select value={filter.action} onChange={e => setFilter({ ...filter, action: e.target.value })} style={{ width: '100%', background: 'var(--glass-bg)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)', color: 'var(--text-primary)', padding: '0.75rem 1rem' }}>
                            <option value="">{t('audit.allActions', {}, language)}</option>
                            {actionOptions.map((action) => (
                                <option key={action} value={action}>{getAuditActionLabel(action, language)}</option>
                            ))}
                        </select>
                    </div>
                    <button onClick={() => setFilter({ user: '', action: '' })} className="btn-secondary" style={{ padding: '0.75rem 1rem' }}>
                        <X size={16} /> {t('common.clear', {}, language)}
                    </button>
                </div>
            )}

            <div className="glass-card" style={{ overflow: 'hidden' }}>
                {logs.length === 0 ? (
                    <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <Activity size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                        <p>{t('audit.noLogs', {}, language)}</p>
                    </div>
                ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                        <thead>
                            <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)' }}>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('audit.columns.time', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('audit.columns.user', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('audit.columns.action', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('audit.columns.target', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('audit.columns.details', {}, language)}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {logs.map(log => {
                                const style = getActionStyle(log.action);
                                return (
                                    <tr key={log.id} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                        <td style={{ padding: '1rem', fontSize: '0.85rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                <Calendar size={14} />
                                                {new Date(log.timestamp).toLocaleString()}
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                <User size={14} color="var(--text-secondary)" />
                                                <span style={{ fontWeight: '500' }}>{log.user}</span>
                                            </div>
                                        </td>
                                        <td style={{ padding: '1rem' }}>
                                            <span style={{ padding: '0.2rem 0.6rem', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '600', background: style.bg, color: style.color }}>
                                                {getAuditActionLabel(log.action, language)}
                                            </span>
                                        </td>
                                        <td style={{ padding: '1rem', fontWeight: '500' }}>{log.target}</td>
                                        <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.875rem', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{log.details}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
