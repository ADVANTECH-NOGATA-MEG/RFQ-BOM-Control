import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import BOMTable from '../components/BOMTable';
import { StorageService } from '../services/StorageService';
import { MaterialService } from '../services/MaterialService';
import { AuditService } from '../services/AuditService';
import { CurrencyService } from '../services/CurrencyService';
import { BOMService } from '../services/BOMService';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import RoleManagement from './RoleManagement';
import { Layout, LogOut, Bell, Search, PlusCircle, Database, ClipboardList, Users, FileText, Package, Activity, Shield, DollarSign, Layers, PanelLeftClose, PanelLeftOpen, Pin, Menu, BarChart3, ExternalLink, Clock } from 'lucide-react';
import { openForecastSystem } from '../utils/forecastLink';
import ForecastUnavailableNotice from '../components/ForecastUnavailableNotice';

export default function Dashboard({ content }) {
    const { user, logout } = useAuth();
    const { language, setLanguage } = useLanguage();
    const navigate = useNavigate();
    const location = useLocation();
    const [materialCount, setMaterialCount] = useState(0);
    const [rfqCount, setRfqCount] = useState(0);
    const [avgRfqLtDays, setAvgRfqLtDays] = useState(null);
    const [bomCount, setBomCount] = useState(0);
    const [auditCount, setAuditCount] = useState(0);

    // Sidebar state: 'open' (full), 'collapsed' (icons only), 'pinned' (always open)
    const [sidebarMode, setSidebarMode] = useState(() => {
        return localStorage.getItem('rfq_sidebar_mode') || 'open';
    });

    const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth <= 768;
            setIsMobile(mobile);
            if (mobile && sidebarMode === 'pinned') setSidebarMode('collapsed');
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [sidebarMode]);

    useEffect(() => {
        MaterialService.getCount().then(c => setMaterialCount(c)).catch(() => { });
        StorageService.getRFQs().then(rfqs => setRfqCount(rfqs.length)).catch(() => { });
        StorageService.getAverageLeadTimeDays().then(setAvgRfqLtDays).catch(() => setAvgRfqLtDays(null));
        BOMService.getCount().then(c => setBomCount(c)).catch(() => { });
        AuditService.getLogs({}).then(logs => setAuditCount(logs.length)).catch(() => { });
    }, [location.pathname]);

    useEffect(() => {
        localStorage.setItem('rfq_sidebar_mode', sidebarMode);
    }, [sidebarMode]);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    const isActive = (path) => location.pathname === path;

    const isCollapsed = sidebarMode === 'collapsed';
    const isPinned = sidebarMode === 'pinned';

    const toggleSidebar = () => {
        if (isCollapsed) setSidebarMode('open');
        else setSidebarMode('collapsed');
    };

    const togglePin = () => {
        if (isPinned) setSidebarMode('open');
        else setSidebarMode('pinned');
    };

    const renderCollapsed = isCollapsed && !isMobile;
    const sidebarWidth = renderCollapsed ? '68px' : '240px';

    return (
        <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
            <ForecastUnavailableNotice />
            {/* Sidebar Overlay for Mobile */}
            {isMobile && sidebarMode === 'open' && (
                <div
                    onClick={() => setSidebarMode('collapsed')}
                    style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 998, backdropFilter: 'blur(4px)' }}
                />
            )}

            {/* Sidebar */}
            <div style={{
                width: isMobile ? '260px' : sidebarWidth,
                minWidth: isMobile ? '260px' : sidebarWidth,
                background: 'rgba(255,255,255,0.85)',
                backdropFilter: 'blur(20px) saturate(1.4)',
                borderRight: '1px solid var(--glass-border)',
                display: 'flex',
                flexDirection: 'column',
                padding: renderCollapsed ? '1rem 0.5rem' : '1.25rem 1rem',
                flexShrink: 0,
                height: '100vh',
                overflowY: 'auto',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), width 0.25s ease',
                position: isMobile ? 'fixed' : 'relative',
                zIndex: 999,
                left: 0,
                top: 0,
                transform: isMobile && sidebarMode !== 'open' ? 'translateX(-100%)' : 'translateX(0)',
                boxShadow: isMobile && sidebarMode === 'open' ? 'var(--shadow-lg)' : 'none',
            }}>
                {/* Logo + Collapse */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '2rem', padding: renderCollapsed ? '0 0.1rem' : '0 0.25rem', justifyContent: renderCollapsed ? 'center' : 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', overflow: 'hidden' }}>
                        <div style={{ background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-light) 100%)', padding: '0.4rem', borderRadius: '8px', boxShadow: '0 2px 8px var(--accent-glow)', flexShrink: 0 }}>
                            <Layout size={18} color="white" />
                        </div>
                        {!renderCollapsed && <span style={{ fontWeight: '700', fontSize: '1rem', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>RFQ BOM Control</span>}
                    </div>
                    {!renderCollapsed && !isMobile && (
                        <div style={{ display: 'flex', gap: '0.15rem' }}>
                            <button onClick={togglePin} title={isPinned ? t('dashboard.unpinSidebar', {}, language) : t('dashboard.pinSidebar', {}, language)}
                                style={{ background: isPinned ? 'var(--accent-subtle)' : 'transparent', border: 'none', padding: '0.25rem', borderRadius: '4px', cursor: 'pointer', color: isPinned ? 'var(--accent)' : 'var(--text-muted)', transition: 'all 0.15s' }}>
                                <Pin size={13} style={{ transform: isPinned ? 'rotate(0deg)' : 'rotate(45deg)', transition: 'transform 0.2s' }} />
                            </button>
                            <button onClick={toggleSidebar} title={t('dashboard.collapseSidebar', {}, language)}
                                style={{ background: 'transparent', border: 'none', padding: '0.25rem', borderRadius: '4px', cursor: 'pointer', color: 'var(--text-muted)' }}>
                                <PanelLeftClose size={14} />
                            </button>
                        </div>
                    )}
                </div>

                {/* Expand button when collapsed */}
                {renderCollapsed && !isMobile && (
                    <button onClick={toggleSidebar} title={t('dashboard.expandSidebar', {}, language)}
                        style={{ background: 'transparent', border: 'none', padding: '0.35rem', borderRadius: '4px', cursor: 'pointer', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', justifyContent: 'center' }}>
                        <PanelLeftOpen size={16} />
                    </button>
                )}

                <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    <SidebarLink icon={<Layout size={18} />} label={t('nav.overview', {}, language)} active={isActive('/overview')} onClick={() => { navigate('/overview'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                    {user?.permissions?.canViewRFQ && (
                        <SidebarLink icon={<FileText size={18} />} label={t('nav.quotations', {}, language)} active={isActive('/quotations')} onClick={() => { navigate('/quotations'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                    )}
                    <SidebarLink icon={<Database size={18} />} label={t('nav.materials', {}, language)} active={isActive('/materials')} onClick={() => { navigate('/materials'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                    {user?.permissions?.canViewBOM && (
                        <SidebarLink icon={<Layers size={18} />} label={t('nav.bom', {}, language)} active={isActive('/bom')} onClick={() => { navigate('/bom'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                    )}
                    {user?.permissions?.canAccessAuditLog && (
                        <SidebarLink icon={<ClipboardList size={18} />} label={t('nav.audit', {}, language)} active={isActive('/audit')} onClick={() => { navigate('/audit'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                    )}
                    {user?.role === 'admin' && (
                        <>
                            <SidebarLink icon={<Database size={18} />} label={t('nav.dbControl', {}, language)} active={isActive('/db-control')} onClick={() => { navigate('/db-control'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                            <SidebarLink icon={<Users size={18} />} label={t('nav.users', {}, language)} active={isActive('/users')} onClick={() => { navigate('/users'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                            <SidebarLink icon={<Shield size={18} />} label={t('nav.roles', {}, language)} active={isActive('/roles')} onClick={() => { navigate('/roles'); if (isMobile) setSidebarMode('collapsed'); }} collapsed={renderCollapsed} />
                        </>
                    )}
                    <div style={{ margin: '0.5rem 0', borderTop: '1px solid var(--glass-border)', opacity: 0.5 }}></div>
                    <SidebarLink 
                        icon={<BarChart3 size={18} />} 
                        label={t('nav.forecast', {}, language)} 
                        onClick={openForecastSystem}
                        collapsed={renderCollapsed}
                        extra={<ExternalLink size={12} style={{ opacity: 0.5 }} />}
                    />
                </nav>

                <div style={{ borderTop: '1px solid var(--glass-border)', paddingTop: '1rem', marginTop: 'auto' }}>
                    {!renderCollapsed && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1rem', padding: '0 0.25rem' }}>
                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--accent), var(--accent-light))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 'bold', color: 'white', boxShadow: '0 2px 8px var(--accent-glow)', flexShrink: 0 }}>
                                {user?.name?.charAt(0)}
                            </div>
                            <div style={{ flex: 1, overflow: 'hidden' }}>
                                <p style={{ fontSize: '0.82rem', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.name}</p>
                                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{user?.role}</p>
                            </div>
                        </div>
                    )}
                    <button
                        onClick={handleLogout}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            justifyContent: renderCollapsed ? 'center' : 'flex-start',
                            color: 'var(--danger)',
                            padding: '0.6rem',
                            borderRadius: 'var(--radius-sm)',
                            background: 'transparent',
                            fontSize: '0.85rem'
                        }}
                        className="hover-red"
                    >
                        <LogOut size={16} />
                        {!renderCollapsed && <span>{t('auth.signOut', {}, language)}</span>}
                    </button>
                </div>
            </div>

            {/* Main Content — this is the scroll container */}
            <div style={{ flex: 1, padding: isMobile ? '0.75rem 0.5rem' : '0.75rem 1.5rem', maxWidth: '1400px', margin: '0 auto', width: '100%', overflowY: 'auto', height: '100vh', overflowX: 'hidden' }}>
                <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {isMobile && (
                            <button onClick={() => setSidebarMode('open')} style={{ background: 'white', border: '1px solid var(--glass-border)', padding: '0.4rem', borderRadius: '8px', cursor: 'pointer', display: 'flex', boxShadow: 'var(--shadow-md)' }}>
                                <Menu size={20} />
                            </button>
                        )}
                        <div>
                            <h1 style={{ fontSize: isMobile ? '1.25rem' : '1.75rem', marginBottom: '0.15rem', fontWeight: '700', lineHeight: 1.2 }}>
                                {content ? null : t('dashboard.welcomeBack', { name: user?.name?.split(' ')[0] }, language)}
                            </h1>
                            {!content && !isMobile && <p style={{ color: 'var(--text-secondary)' }}>{t('dashboard.subtitle', {}, language)}</p>}
                        </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        <label htmlFor="shell-language" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            {t('common.language', {}, language)}
                        </label>
                        <select
                            id="shell-language"
                            aria-label={t('common.language', {}, language)}
                            value={language}
                            onChange={(event) => setLanguage(event.target.value)}
                            style={{
                                border: '1px solid var(--glass-border)',
                                background: 'white',
                                borderRadius: '8px',
                                padding: '0.35rem 0.5rem',
                                color: 'var(--text-primary)',
                                fontSize: '0.85rem'
                            }}
                        >
                            <option value="en">English</option>
                            <option value="zh-TW">繁體中文</option>
                            <option value="ja">日本語</option>
                        </select>
                        <div style={{ padding: '0.5rem', borderRadius: '10px', cursor: 'pointer', background: 'white', border: '1px solid var(--glass-border)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)', display: 'flex' }}>
                            <Bell size={18} color="var(--text-secondary)" />
                        </div>
                    </div>
                </header>

                {content || (
                    <>
                        {/* Quick Stats */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1.25rem', marginBottom: '2rem' }}>
                            {user?.permissions?.canViewRFQ && <StatCard icon={<FileText size={22} />} label={t('nav.quotations', {}, language)} value={rfqCount} color="var(--accent)" bg="var(--accent-subtle)" onClick={() => navigate('/quotations')} />}
                            {user?.permissions?.canViewRFQ && (
                                <StatCard
                                    icon={<Clock size={22} />}
                                    label={t('dashboard.avgRfqLt', {}, language)}
                                    value={avgRfqLtDays === null ? t('overview.na', {}, language) : t('overview.metric.daysValue', { days: avgRfqLtDays }, language)}
                                    color="#0ea5e9"
                                    bg="rgba(14, 165, 233, 0.1)"
                                />
                            )}
                            <StatCard icon={<Package size={22} />} label={t('nav.materials', {}, language)} value={materialCount.toLocaleString()} color="var(--purple)" bg="var(--purple-bg)" onClick={() => navigate('/materials')} />
                            {user?.permissions?.canViewBOM && <StatCard icon={<Layers size={22} />} label={t('nav.bom', {}, language)} value={bomCount} color="#8b5cf6" bg="rgba(139,92,246,0.1)" onClick={() => navigate('/bom')} />}
                            {user?.permissions?.canAccessAuditLog && (
                                <StatCard icon={<Activity size={22} />} label={t('overview.cards.auditActions', {}, language)} value={auditCount} color="var(--success)" bg="var(--success-bg)" onClick={() => navigate('/audit')} />
                            )}
                            {user?.permissions?.canViewPrices && (
                                <StatCard icon={<DollarSign size={22} />} label={t('dashboard.usdJpy', { key: CurrencyService.getCurrentRate().key }, language)} value={`¥${CurrencyService.getCurrentRate().rate}`} color="#f59e0b" bg="rgba(245, 158, 11, 0.1)" />
                            )}
                        </div>
                    </>
                )}
            </div>

            <style>{`
                .hover-red:hover { background: var(--danger-bg) !important; }
                .stat-card-hover:hover { transform: translateY(-2px); box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1); }
            `}</style>
        </div>
    );
}

function SidebarLink({ icon, label, active = false, onClick, collapsed = false, extra }) {
    return (
        <div
            onClick={onClick}
            title={collapsed ? label : undefined}
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: collapsed ? '0.6rem' : '0.6rem 0.8rem',
                justifyContent: collapsed ? 'center' : 'flex-start',
                borderRadius: 'var(--radius-sm)',
                background: active ? 'var(--accent-subtle)' : 'transparent',
                border: active ? '1px solid rgba(79, 70, 229, 0.1)' : '1px solid transparent',
                color: active ? 'var(--accent)' : 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'var(--transition)',
                fontSize: '0.85rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
            }}
        >
            <span style={{ flexShrink: 0 }}>{icon}</span>
            {!collapsed && (
                <div style={{ flex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: active ? '600' : '500' }}>{label}</span>
                    {extra}
                </div>
            )}
        </div>
    );
}

function StatCard({ icon, label, value, color, bg, onClick }) {
    return (
        <div
            className="glass-card stat-card-hover"
            onClick={onClick}
            style={{
                padding: '1.25rem 1.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
                cursor: onClick ? 'pointer' : 'default',
                transition: 'all 0.2s ease'
            }}
        >
            <div style={{ background: bg, color, padding: '0.7rem', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {icon}
            </div>
            <div>
                <p style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{value}</p>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{label}</p>
            </div>
        </div>
    );
}
