import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { StorageService } from '../services/StorageService';
import { MaterialService } from '../services/MaterialService';
import { CurrencyService } from '../services/CurrencyService';
import { BOMService } from '../services/BOMService';
import { AuditService } from '../services/AuditService';
import { DashboardMetricsService } from '../services/DashboardMetricsService';
import { RFQReplyControlService } from '../services/RFQReplyControlService';
import { FeatureCoverageService } from '../services/FeatureCoverageService';
import { SLOReportService } from '../services/SLOReportService';
import { ManagementIndicatorService } from '../services/ManagementIndicatorService';
import { DashboardAnalyticsService } from '../services/DashboardAnalyticsService';
import { ComplianceReportingService } from '../services/ComplianceReportingService';
import { OperationalContinuityService } from '../services/OperationalContinuityService';
import { InteractionInsightsService } from '../services/InteractionInsightsService';
import { getSlaSummary } from '../services/latencyMetricsService';
import { getSubfeatureActionCount } from '../services/SubfeatureCatalogService';
import { api } from '../services/api';
import { openForecastSystem } from '../utils/forecastLink';
import { 
    FileText, 
    Package, 
    Layers, 
    Activity, 
    PlusCircle, 
    Upload, 
    Clock, 
    ArrowRight,
    TrendingUp,
    Briefcase,
    CheckCircle,
    AlertCircle,
    Zap,
    BarChart3
} from 'lucide-react';

export default function OverviewDashboard() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const { language } = useLanguage();
    const [stats, setStats] = useState({
        quotations: 0,
        materials: 0,
        boms: 0,
        auditLogs: 0
    });
    const [recentQuotations, setRecentQuotations] = useState([]);
    const [recentMaterials, setRecentMaterials] = useState([]);
    const [loading, setLoading] = useState(true);
    const [overview, setOverview] = useState({
        kpis: { rfqTotal: 0, overdue: 0, weeklyCloseRate: 0 },
        funnel: { draft: 0, submitted: 0, comparison: 0, approved: 0, rejected: 0, closed: 0 },
        expanded: { marginHealth: { avgMarginPct: 0, lowMarginCount: 0 }, approvalThroughput: { pending: 0, approved: 0 }, quoteAging: { lt7d: 0, d7to14: 0, d14to30: 0, gt30d: 0 }, dataQualityScore: 0 },
        alerts: []
    });
    const [replyMetrics, setReplyMetrics] = useState({
        monthly: [],
        outcome: { won: 0, lost: 0, pending: 0, wonPct: 0, lostPct: 0, pendingPct: 0 },
        ve: { amountJpy: 0, targetJpy: 40000000, progressPct: 0 },
        lt: { avgDays: 0, over4Weeks: 0 },
        proposalLt: { avgDays: 0, samples: 0, bands: { lt2w: 0, w2to3: 0, w3to4: 0, gt4w: 0 } }
    });
    const [insightPanel, setInsightPanel] = useState(null);
    const [programCoverage, setProgramCoverage] = useState({ total: 0, enabled: 0, implemented: 0, partial: 0, planned: 0, completionPct: 0 });
    const [sloReport, setSloReport] = useState({ ui: { pass: true, worstP95: 0 }, api: { pass: true, p95: 0, status: 'unknown' }, overallPass: false });
    const [managementIndicators, setManagementIndicators] = useState({ pendingApprovals: 0, escalationCandidates: 0, approvalLockedCount: 0, actionabilityScore: 0, aiReadinessScore: 0, integrationReliabilityScore: 0, quoteReadinessScore: 0, workflowExecutionScore: 0, workflowMatrixReadinessScore: 0, delegationCoverageScore: 0, workflowAuditTraceScore: 0, interactionReadinessScore: 0, exportGovernanceScore: 0, retentionComplianceScore: 0, intakeAutomationScore: 0 });
    const [analyticsMeta, setAnalyticsMeta] = useState({ quality: { avgMarginPct: 0, missingKeyFields: 0 }, risk: { overdue: 0, lowMarginCount: 0, pendingApprovals: 0 } });
    const [complianceMeta, setComplianceMeta] = useState({ highRiskAlerts: 0, lockedRecords: 0, missingReasonCount: 0, internalControlScore: 0 });
    const [continuityMeta, setContinuityMeta] = useState({ backupEnabled: false, lastBackupAt: null, controlReportId: null, controlGeneratedAt: null });
    const [interactionMeta, setInteractionMeta] = useState({ counterOffers: 0, followupEvents: 0, opened: 0, clicked: 0, clickThroughRate: 0 });
    const [opsMeta, setOpsMeta] = useState({ healthy: false, p95: 0, uatEnabled: false, timelineCoverage: 0, retryCompensationReady: false });
    const [pricingMeta, setPricingMeta] = useState({ nreCoverage: 0, moqRuleCoverage: 0, riskModelCoverage: 0, pricingGovernanceScore: 0 });
    const [latencyMeta, setLatencyMeta] = useState({ total: 0, compliant: 0, violating: 0, compliancePct: 100, thresholdMs: 500, worstP95: 0 });

    useEffect(() => {
        const loadDashboardData = async () => {
            setLoading(true);
            try {
                const [rfqs, materialCount, bomCount, logs, overviewMetrics, analyticsOverview, complianceSummary, backupStatus, controlReport, interactionSummary, opsSummary, pricingSummary] = await Promise.all([
                    StorageService.getRFQs(),
                    MaterialService.getCount(),
                    BOMService.getCount(),
                    AuditService.getLogs({}),
                    DashboardMetricsService.getOverview(),
                    DashboardAnalyticsService.getOverview().catch(() => null),
                    ComplianceReportingService.getSummary().catch(() => null),
                    OperationalContinuityService.getBackupStatus().catch(() => null),
                    ComplianceReportingService.getInternalControlReport().catch(() => null),
                    InteractionInsightsService.getSummary().catch(() => null),
                    api.ops.summary().then((r) => r?.data || r).catch(() => null),
                    api.pricing.summary().then((r) => r?.data || r).catch(() => null)
                ]);

                const approvedCount = rfqs.filter(r => r.status === 'approved').length;
                const pendingCount = rfqs.filter(r => ['submitted', 'pending', 'submitted_l1', 'submitted_l2', 'submitted_l3'].includes(String(r.status || '').toLowerCase())).length;

                setStats({
                    quotations: rfqs.length,
                    approved: approvedCount,
                    pending: pendingCount,
                    materials: materialCount,
                    boms: bomCount,
                    auditLogs: logs.length
                });

                const sortedQuotations = rfqs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                setRecentQuotations(sortedQuotations.slice(0, 5));

                const mats = await MaterialService.getAll();
                const sortedMaterials = mats.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                setRecentMaterials(sortedMaterials.slice(0, 5));
                setOverview(overviewMetrics);
                if (analyticsOverview) {
                    setAnalyticsMeta({
                        quality: analyticsOverview.quality || { avgMarginPct: 0, missingKeyFields: 0 },
                        risk: analyticsOverview.risk || { overdue: 0, lowMarginCount: 0, pendingApprovals: 0 },
                    });
                }
                if (complianceSummary) {
                    setComplianceMeta(complianceSummary);
                }
                if (backupStatus || controlReport) {
                    setContinuityMeta({
                        backupEnabled: !!backupStatus?.enabled,
                        lastBackupAt: backupStatus?.lastBackupAt || backupStatus?.lastSuccessAt || null,
                        controlReportId: controlReport?.reportId || null,
                        controlGeneratedAt: controlReport?.generatedAt || null,
                    });
                }
                if (interactionSummary) {
                    setInteractionMeta(interactionSummary);
                }
                if (opsSummary) {
                    setOpsMeta(opsSummary);
                }
                if (pricingSummary) {
                    setPricingMeta(pricingSummary);
                }
                setReplyMetrics(RFQReplyControlService.getMetrics(rfqs));
                const coverage = FeatureCoverageService.getCoverage();
                const slo = await SLOReportService.getReport();
                const subfeatureLatencySla = getSlaSummary({ prefix: 'subfeature.', thresholdMs: 500 });
                setProgramCoverage(coverage);
                setSloReport(slo);
                setLatencyMeta(subfeatureLatencySla);
                setManagementIndicators(ManagementIndicatorService.build(rfqs, { programCoverage: coverage, sloReport: slo }));

            } catch (error) {
                console.error("Error loading dashboard data:", error);
            } finally {
                setLoading(false);
            }
        };

        loadDashboardData();
    }, []);

    const getGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return t('overview.greetingMorning', {}, language);
        if (hour < 18) return t('overview.greetingAfternoon', {}, language);
        return t('overview.greetingEvening', {}, language);
    };

    if (loading) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
                <div className="animate-spin" style={{ width: '40px', height: '40px', border: '4px solid var(--accent)', borderTopColor: 'transparent', borderRadius: '50%' }}></div>
            </div>
        );
    }

    return (
        <div className="animate-fade-in" style={{ paddingBottom: '3rem' }}>
            {insightPanel && (
                <>
                    <div
                        onClick={() => setInsightPanel(null)}
                        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 99990 }}
                    />
                    <div style={{
                        position: 'fixed', top: 0, right: 0, bottom: 0, width: '460px',
                        background: 'white', zIndex: 99991, boxShadow: '-8px 0 28px rgba(0,0,0,0.2)',
                        overflowY: 'auto', padding: '1.25rem 1.2rem'
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0 }}>{insightPanel.title}</h3>
                            <button className="btn-secondary" onClick={() => setInsightPanel(null)}>{t('common.close', {}, language)}</button>
                        </div>
                        <div style={{ marginBottom: '0.9rem', padding: '0.9rem', border: '1px solid #e5e7eb', borderRadius: '12px', background: '#f8fafc' }}>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>{t('overview.snapshot', {}, language)}</p>
                            <p style={{ fontSize: '1.45rem', fontWeight: 800 }}>{insightPanel.value}</p>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{insightPanel.subValue}</p>
                            <div style={{ marginTop: '0.6rem' }}>
                                <div style={{ height: '8px', borderRadius: '999px', background: '#e5e7eb', overflow: 'hidden' }}>
                                    <div style={{ width: `${Math.max(15, Math.min(100, Number(String(insightPanel.value).replace(/[^\d.]/g, '')) || 40))}%`, height: '100%', background: 'linear-gradient(90deg, #4f46e5 0%, #06b6d4 100%)' }} />
                                </div>
                            </div>
                        </div>
                        {(insightPanel.signals?.length > 0) && (
                            <div style={{ marginBottom: '0.9rem', padding: '0.8rem', border: '1px solid #e5e7eb', borderRadius: '10px', background: '#ffffff' }}>
                                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.5rem' }}>{t('overview.visualSignals', {}, language)}</h4>
                                {insightPanel.signals.map((sig, i) => (
                                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 40px', alignItems: 'center', gap: '0.45rem', marginBottom: i === insightPanel.signals.length - 1 ? 0 : '0.4rem' }}>
                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{sig.label}</span>
                                        <div style={{ height: '7px', borderRadius: '999px', background: '#eef2ff', overflow: 'hidden' }}>
                                            <div style={{ width: `${sig.value}%`, height: '100%', background: sig.value < 30 ? '#f59e0b' : '#6366f1' }} />
                                        </div>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, textAlign: 'right' }}>{sig.value}%</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div style={{ marginBottom: '0.9rem' }}>
                            <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.4rem' }}>{t('overview.analysis', {}, language)}</h4>
                            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{insightPanel.analysis}</p>
                        </div>
                        <div>
                            <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.4rem' }}>{t('overview.recommendedActions', {}, language)}</h4>
                            {(insightPanel.actions || []).map((a, i) => (
                                <div key={`${a}-${i}`} style={{ fontSize: '0.82rem', color: 'var(--text-primary)', padding: '0.45rem 0.55rem', border: '1px solid #e5e7eb', borderRadius: '8px', marginBottom: '0.45rem', background: 'white' }}>
                                    {a}
                                </div>
                            ))}
                        </div>
                    </div>
                </>
            )}
            {/* --- Hero Greeting Section --- */}
            <div style={{ 
                marginBottom: '2.5rem', 
                padding: '2rem', 
                borderRadius: '24px', 
                background: 'linear-gradient(135deg, var(--accent) 0%, #6366f1 100%)',
                color: 'white',
                boxShadow: '0 10px 40px -10px rgba(79, 70, 229, 0.4)',
                position: 'relative',
                overflow: 'hidden'
            }}>
                <div style={{ position: 'relative', zIndex: 1 }}>
                    <h2 style={{ fontSize: '2.2rem', fontWeight: '800', marginBottom: '0.5rem' }}>
                        {getGreeting()}, {user?.name?.split(' ')[0] || t('overview.defaultUser', {}, language)}!
                    </h2>
                    <p style={{ opacity: 0.9, fontSize: '1.1rem', maxWidth: '600px', lineHeight: 1.6 }}>
                        {t('overview.heroSummary', { approved: stats.approved, pending: stats.pending }, language)}
                    </p>
                </div>
                {/* Decorative background circle */}
                <div style={{ position: 'absolute', right: '-50px', top: '-50px', width: '250px', height: '250px', borderRadius: '50%', background: 'rgba(255,255,255,0.1)', zIndex: 0 }}></div>
            </div>

            {/* --- KPI Tiles with Mini Graphs --- */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
                <KPICard
                    icon={<Briefcase size={22} />}
                    label={t('overview.cards.rfqTotal', {}, language)}
                    value={overview.kpis.rfqTotal}
                    subValue={`${overview.kpis.weeklyCloseRate}% Close Rate`}
                    trend={t('overview.cards.live', {}, language)}
                    color="#2563eb"
                    bg="rgba(37, 99, 235, 0.08)"
                    graphColor="#60a5fa"
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.rfqTotal.title', {}, language),
                        value: String(overview.kpis.rfqTotal || 0),
                        subValue: t('overview.insights.rfqTotal.subValue', { rate: overview.kpis.weeklyCloseRate }, language),
                        analysis: t('overview.insights.rfqTotal.analysis', {}, language),
                        actions: [t('overview.insights.actions.openQuotations', {}, language), t('overview.insights.actions.filterPendingReviewed', {}, language), t('overview.insights.actions.checkOverdueAlerts', {}, language)],
                        signals: [
                            { label: '成交率', value: overview.kpis.weeklyCloseRate || 0 },
                            { label: '待審率', value: Math.round(((stats.pending || 0) / (stats.quotations || 1)) * 100) },
                            { label: '核准率', value: Math.round(((stats.approved || 0) / (stats.quotations || 1)) * 100) },
                        ]
                    })}
                />
                <KPICard 
                    icon={<FileText size={22} />} 
                    label={t('overview.cards.quotations', {}, language)} 
                    value={stats.quotations} 
                    subValue={t('overview.cards.approvedCount', { count: stats.approved }, language)}
                    trend="+12%"
                    color="#4f46e5" 
                    bg="rgba(79, 70, 229, 0.08)"
                    graphColor="#818cf8"
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.quotation.title', {}, language),
                        value: String(stats.quotations || 0),
                        subValue: t('overview.cards.approvedCount', { count: stats.approved || 0 }, language),
                        analysis: t('overview.insights.quotation.analysis', {}, language),
                        actions: [t('overview.insights.actions.openQuotationList', {}, language), t('overview.insights.actions.reviewDraftAging', {}, language), t('overview.insights.actions.prioritizeL1L2L3', {}, language)],
                        signals: [
                            { label: '核准', value: Math.round(((overview.funnel.approved || 0) / (stats.quotations || 1)) * 100) },
                            { label: '提交', value: Math.round(((overview.funnel.submitted || 0) / (stats.quotations || 1)) * 100) },
                            { label: '草稿', value: Math.round(((overview.funnel.draft || 0) / (stats.quotations || 1)) * 100) },
                        ]
                    })}
                />
                <KPICard 
                    icon={<Package size={22} />} 
                    label={t('overview.cards.materials', {}, language)} 
                    value={stats.materials.toLocaleString()} 
                    subValue={t('overview.cards.inventoryTotal', {}, language)}
                    trend={t('overview.cards.materialTrend', {}, language)}
                    color="#7c3aed" 
                    bg="rgba(124, 58, 237, 0.08)"
                    graphColor="#a78bfa"
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.material.title', {}, language),
                        value: String(stats.materials || 0),
                        subValue: t('overview.cards.inventoryTotal', {}, language),
                        analysis: t('overview.insights.material.analysis', {}, language),
                        actions: [t('overview.insights.actions.openMaterialDb', {}, language), t('overview.insights.actions.syncLatestPrices', {}, language), t('overview.insights.actions.checkMissingSpecs', {}, language)],
                        signals: []
                    })}
                />
                <KPICard 
                    icon={<Layers size={22} />} 
                    label={t('overview.cards.bomModels', {}, language)} 
                    value={stats.boms} 
                    subValue={t('overview.cards.activeModels', {}, language)}
                    trend={t('overview.cards.new', {}, language)}
                    color="#ec4899" 
                    bg="rgba(236, 72, 153, 0.08)"
                    graphColor="#f472b6"
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.bom.title', {}, language),
                        value: String(stats.boms || 0),
                        subValue: t('overview.cards.activeModels', {}, language),
                        analysis: t('overview.insights.bom.analysis', {}, language),
                        actions: [t('overview.insights.actions.openBomManagement', {}, language), t('overview.insights.actions.reviewRecentBomChanges', {}, language), t('overview.insights.actions.validateBomCompleteness', {}, language)],
                        signals: []
                    })}
                />
                <KPICard 
                    icon={<Activity size={22} />} 
                    label={t('overview.cards.auditActions', {}, language)} 
                    value={stats.auditLogs} 
                    subValue={t('overview.cards.systemLogs', {}, language)}
                    trend={t('overview.cards.stable', {}, language)}
                    color="#10b981" 
                    bg="rgba(16, 185, 129, 0.08)"
                    graphColor="#34d399"
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.audit.title', {}, language),
                        value: String(stats.auditLogs || 0),
                        subValue: t('overview.cards.systemLogs', {}, language),
                        analysis: t('overview.insights.audit.analysis', {}, language),
                        actions: [t('overview.insights.actions.openAuditLog', {}, language), t('overview.insights.actions.filterCriticalActions', {}, language), t('overview.insights.actions.investigateRepeatedFailures', {}, language)],
                        signals: []
                    })}
                />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }} className="mobile-grid-1">
                <div className="glass-card" style={{ padding: '1.25rem', border: 'none', background: 'white', cursor: 'pointer' }}
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.funnel.title', {}, language),
                        value: t('overview.cards.approvedCount', { count: overview.funnel.approved || 0 }, language),
                        subValue: t('overview.insights.funnel.subValue', { draft: overview.funnel.draft || 0, submitted: overview.funnel.submitted || 0 }, language),
                        analysis: t('overview.insights.funnel.analysis', {}, language),
                        actions: [t('overview.insights.actions.openQuotations', {}, language), t('overview.insights.actions.filterDraftItems', {}, language), t('overview.insights.actions.reviewPendingApprovers', {}, language)],
                        signals: [
                            { label: '核准', value: Math.round(((overview.funnel.approved || 0) / (stats.quotations || 1)) * 100) },
                            { label: '提交', value: Math.round(((overview.funnel.submitted || 0) / (stats.quotations || 1)) * 100) },
                            { label: '草稿', value: Math.round(((overview.funnel.draft || 0) / (stats.quotations || 1)) * 100) },
                        ]
                    })}
                >
                    <h3 style={{ fontSize: '1.24rem', fontWeight: '800', marginBottom: '0.85rem' }}>{t('overview.funnelSummary', {}, language)}</h3>
                    <p style={{ marginBottom: '0.45rem', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 600 }}>{t('overview.funnelDraft', { count: overview.funnel.draft }, language)}</p>
                    <p style={{ marginBottom: '0.45rem', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 600 }}>{t('overview.funnelSubmitted', { count: overview.funnel.submitted }, language)}</p>
                    <p style={{ marginBottom: '0.45rem', color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 700 }}>{t('overview.funnelApproved', { count: overview.funnel.approved }, language)}</p>
                    <p style={{ marginBottom: 0, color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 600 }}>{t('overview.funnelRejected', { count: overview.funnel.rejected }, language)}</p>
                </div>
                <div className="glass-card" style={{ padding: '1.25rem', border: 'none', background: 'white', cursor: 'pointer' }}
                    onClick={() => setInsightPanel({
                        title: t('overview.insights.alerts.title', {}, language),
                        value: String(overview.alerts.length || 0),
                        subValue: overview.alerts.length ? t('overview.insights.alerts.activeFound', {}, language) : t('overview.noActiveAlerts', {}, language),
                        analysis: t('overview.insights.alerts.analysis', {}, language),
                        actions: [t('overview.insights.actions.openAuditLog', {}, language), t('overview.insights.actions.inspectCriticalAlertSource', {}, language), t('overview.insights.actions.escalateOverdueRfqs', {}, language)],
                        signals: []
                    })}
                >
                    <h3 style={{ fontSize: '1.24rem', fontWeight: '800', marginBottom: '0.85rem' }}>{t('overview.alerts', {}, language)}</h3>
                    {overview.alerts.length ? (
                        overview.alerts.map((alert) => (
                            <p key={alert.message} style={{ marginBottom: '0.45rem', color: '#b45309', fontSize: '1rem', fontWeight: '700' }}>
                                {alert.message}
                            </p>
                        ))
                    ) : (
                        <p style={{ marginBottom: 0, color: 'var(--text-secondary)', fontSize: '1rem', fontWeight: 600 }}>{t('overview.noActiveAlerts', {}, language)}</p>
                    )}
                </div>
            </div>

            <div className="glass-card" style={{ padding: '1.25rem', border: 'none', background: 'white', marginBottom: '2rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.9rem' }}>Program Delivery Status</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    <MetricChip label="Feature Registry" value={`${programCoverage.enabled}/${programCoverage.total}`} sub={`Implemented: ${programCoverage.implemented}, Partial: ${programCoverage.partial}, Planned: ${programCoverage.planned}`} />
                    <MetricChip label="Feature Completion" value={`${programCoverage.completionPct}%`} sub="Based on implementation status mapping" />
                    <MetricChip label="UI SLO (P95)" value={`${sloReport.ui.worstP95} ms`} sub={sloReport.ui.pass ? 'PASS <= 500ms' : 'FAIL > 500ms'} />
                    <MetricChip label="API SLO (P95)" value={`${sloReport.api.p95} ms`} sub={`${sloReport.api.status.toUpperCase()} / ${sloReport.api.pass ? 'PASS' : 'FAIL'}`} />
                </div>
            </div>

            <div className="glass-card" style={{ padding: '1.25rem', border: 'none', background: 'white', marginBottom: '2rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.9rem' }}>Expanded Analytics</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    <MetricChip
                        label="Margin Health"
                        value={`${overview.expanded?.marginHealth?.avgMarginPct ?? 0}%`}
                        sub={`Low margin: ${overview.expanded?.marginHealth?.lowMarginCount ?? 0}`}
                    />
                    <MetricChip
                        label="Approval Throughput"
                        value={`${overview.expanded?.approvalThroughput?.approved ?? 0}`}
                        sub={`Pending: ${overview.expanded?.approvalThroughput?.pending ?? 0}`}
                    />
                    <MetricChip
                        label="Quote Aging (>30d)"
                        value={`${overview.expanded?.quoteAging?.gt30d ?? 0}`}
                        sub={`7-14d: ${overview.expanded?.quoteAging?.d7to14 ?? 0}`}
                    />
                    <MetricChip
                        label="Data Quality Score"
                        value={`${overview.expanded?.dataQualityScore ?? 0}`}
                        sub="Schema completeness proxy"
                    />
                </div>
            </div>

            <div className="glass-card" style={{ padding: '1.25rem', border: 'none', background: 'white', marginBottom: '2rem' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.9rem' }}>Management Indicators</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
                    <MetricChip label="Pending Approvals" value={`${managementIndicators.pendingApprovals}`} sub="L1/L2/L3 queue" />
                    <MetricChip label="Escalation Candidates" value={`${managementIndicators.escalationCandidates}`} sub="Pending > 24h" />
                    <MetricChip label="Approval Locked Records" value={`${managementIndicators.approvalLockedCount}`} sub="Approved or closed" />
                    <MetricChip label="Actionability Score" value={`${managementIndicators.actionabilityScore}`} sub="Coverage + SLO composite" />
                    <MetricChip label="AI Readiness" value={`${managementIndicators.aiReadinessScore}`} sub="AI feature operational readiness" />
                    <MetricChip label="Integration Reliability" value={`${managementIndicators.integrationReliabilityScore}`} sub="Integration API stability proxy" />
                    <MetricChip label="Quote Readiness" value={`${managementIndicators.quoteReadinessScore}`} sub="Quote generation operational readiness" />
                    <MetricChip label="Workflow Execution" value={`${managementIndicators.workflowExecutionScore}`} sub="Approval flow throughput score" />
                    <MetricChip label="Workflow Matrix Readiness" value={`${managementIndicators.workflowMatrixReadinessScore}`} sub="Approval matrix consistency score" />
                    <MetricChip label="Delegation Coverage" value={`${managementIndicators.delegationCoverageScore}`} sub="Delegation policy readiness score" />
                    <MetricChip label="Workflow Audit Trace" value={`${managementIndicators.workflowAuditTraceScore}`} sub="Workflow audit traceability score" />
                    <MetricChip label="Interaction Readiness" value={`${managementIndicators.interactionReadinessScore}`} sub="Follow-up handling readiness score" />
                    <MetricChip label="Export Governance" value={`${managementIndicators.exportGovernanceScore}`} sub="Secure export control score" />
                    <MetricChip label="Retention Compliance" value={`${managementIndicators.retentionComplianceScore}`} sub="Record retention policy score" />
                    <MetricChip label="Intake Automation" value={`${managementIndicators.intakeAutomationScore}`} sub="Parser/vault/batch automation score" />
                    <MetricChip label="Analytics Data Quality" value={`${analyticsMeta.quality.missingKeyFields}`} sub={`Avg margin: ${analyticsMeta.quality.avgMarginPct}%`} />
                    <MetricChip label="Analytics Risk Score" value={`${analyticsMeta.risk.overdue + analyticsMeta.risk.lowMarginCount}`} sub={`Pending: ${analyticsMeta.risk.pendingApprovals}`} />
                    <MetricChip label="Compliance Risk Alerts" value={`${complianceMeta.highRiskAlerts}`} sub={`Locked: ${complianceMeta.lockedRecords}`} />
                    <MetricChip label="Internal Control Score" value={`${complianceMeta.internalControlScore}`} sub={`Missing reason: ${complianceMeta.missingReasonCount}`} />
                    <MetricChip label="Backup Continuity" value={continuityMeta.backupEnabled ? 'ENABLED' : 'DISABLED'} sub={continuityMeta.lastBackupAt ? `Last: ${new Date(continuityMeta.lastBackupAt).toLocaleString()}` : 'No backup timestamp'} />
                    <MetricChip label="Control Report Freshness" value={continuityMeta.controlReportId || 'N/A'} sub={continuityMeta.controlGeneratedAt ? `Generated: ${new Date(continuityMeta.controlGeneratedAt).toLocaleString()}` : 'No report generated'} />
                    <MetricChip label="Counter Offers" value={`${interactionMeta.counterOffers}`} sub={`Follow-ups: ${interactionMeta.followupEvents}`} />
                    <MetricChip label="Interaction CTR" value={`${interactionMeta.clickThroughRate}%`} sub={`Open: ${interactionMeta.opened}, Click: ${interactionMeta.clicked}`} />
                    <MetricChip label="Ops Reliability" value={opsMeta.healthy ? 'HEALTHY' : 'DEGRADED'} sub={`P95: ${opsMeta.p95} ms`} />
                    <MetricChip label="Ops Timeline/UAT" value={`${opsMeta.timelineCoverage}%`} sub={`UAT: ${opsMeta.uatEnabled ? 'ON' : 'OFF'} / Retry: ${opsMeta.retryCompensationReady ? 'READY' : 'N/A'}`} />
                    <MetricChip label="Pricing Governance" value={`${pricingMeta.pricingGovernanceScore}`} sub={`NRE: ${pricingMeta.nreCoverage}% / MOQ: ${pricingMeta.moqRuleCoverage}% / Risk: ${pricingMeta.riskModelCoverage}%`} />
                    <MetricChip label="Subfeature Latency SLA" value={`${latencyMeta.compliancePct}%`} sub={`Compliant: ${latencyMeta.compliant}/${latencyMeta.total} @ <=${latencyMeta.thresholdMs}ms`} />
                    <MetricChip label="Subfeature Worst P95" value={`${latencyMeta.worstP95} ms`} sub={latencyMeta.violating ? `${latencyMeta.violating} violating interaction(s)` : 'No SLA violations'} />
                    <MetricChip label="Subfeature Latency Coverage" value={`${latencyMeta.total}`} sub="Tracked subfeature interactions with latency profile" />
                    <MetricChip label="Subfeature Catalog Size" value={`${getSubfeatureActionCount()}`} sub="Total child-layer actions in scope" />
                </div>
            </div>

            <div className="glass-card" style={{ padding: '1.5rem', border: 'none', background: 'white', marginBottom: '2rem', cursor: 'pointer' }}
                onClick={() => setInsightPanel({
                    title: t('overview.insights.replyControl.title', {}, language),
                    value: t('overview.metric.daysValue', { days: replyMetrics.lt.avgDays || 0 }, language),
                    subValue: t('overview.metric.over4Weeks', { count: replyMetrics.lt.over4Weeks || 0 }, language),
                    analysis: t('overview.insights.replyControl.analysis', {}, language),
                    actions: [t('overview.insights.actions.openQuotations', {}, language), t('overview.insights.actions.checkPendingOver4Weeks', {}, language), t('overview.insights.actions.reviewProposalLtDistribution', {}, language)],
                    signals: [
                        { label: '勝率', value: Math.round(replyMetrics.outcome.wonPct || 0) },
                        { label: '敗率', value: Math.round(replyMetrics.outcome.lostPct || 0) },
                        { label: '待定', value: Math.round(replyMetrics.outcome.pendingPct || 0) },
                    ]
                })}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '700', margin: 0 }}>{t('overview.rfqReplyControl', {}, language)}</h3>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t('overview.monthlyAnnualIndicators', {}, language)}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
                    <MetricChip label={t('overview.metric.veAmountYearJpy', {}, language)} value={`¥${Number(replyMetrics.ve.amountJpy || 0).toLocaleString()}`} sub={t('overview.metric.targetProgress', { target: Number(replyMetrics.ve.targetJpy || 0).toLocaleString(), progress: replyMetrics.ve.progressPct }, language)} />
                    <MetricChip label={t('overview.metric.outcomeYear', {}, language)} value={t('overview.metric.outcomeValue', { won: replyMetrics.outcome.won, lost: replyMetrics.outcome.lost, pending: replyMetrics.outcome.pending }, language)} sub={t('overview.metric.outcomeSub', { won: replyMetrics.outcome.wonPct, lost: replyMetrics.outcome.lostPct, pending: replyMetrics.outcome.pendingPct }, language)} />
                    <MetricChip label={t('overview.metric.avgReplyLt', {}, language)} value={t('overview.metric.daysValue', { days: replyMetrics.lt.avgDays }, language)} sub={t('overview.metric.over4Weeks', { count: replyMetrics.lt.over4Weeks }, language)} />
                    <MetricChip label={t('overview.metric.proposalLt', {}, language)} value={t('overview.metric.daysValue', { days: replyMetrics.proposalLt.avgDays }, language)} sub={t('overview.metric.approvedSamples', { count: replyMetrics.proposalLt.samples }, language)} />
                    <MetricChip label={t('overview.metric.lastMonthWinRate', {}, language)} value={`${replyMetrics.monthly.length ? replyMetrics.monthly[replyMetrics.monthly.length - 1].winRate : 0}%`} sub={replyMetrics.monthly.length ? `${replyMetrics.monthly[replyMetrics.monthly.length - 1].month}` : t('overview.na', {}, language)} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '2.1fr 1fr', gap: '1rem' }} className="mobile-grid-1">
                    <div style={{ border: '1px solid #e5e7eb', borderRadius: '12px', padding: '0.9rem', background: '#fcfdff' }}>
                        <h4 style={{ margin: 0, marginBottom: '0.75rem', fontSize: '0.86rem', color: 'var(--text-secondary)', fontWeight: 700 }}>{t('overview.monthlyRfqVolumeWinRate', {}, language)}</h4>
                        <ReplyMonthlyChart rows={replyMetrics.monthly} language={language} />
                    </div>
                    <div style={{ border: '1px solid #e5e7eb', borderRadius: '12px', padding: '0.9rem', background: '#fcfdff' }}>
                        <h4 style={{ margin: 0, marginBottom: '0.75rem', fontSize: '0.86rem', color: 'var(--text-secondary)', fontWeight: 700 }}>{t('overview.metric.outcomeYear', {}, language)}</h4>
                        <OutcomeDonut outcome={replyMetrics.outcome} language={language} />
                    </div>
                </div>
                <div style={{ marginTop: '1rem', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '0.9rem', background: '#fcfdff' }}>
                    <h4 style={{ margin: 0, marginBottom: '0.75rem', fontSize: '0.86rem', color: 'var(--text-secondary)', fontWeight: 700 }}>{t('overview.proposalLtDistribution', {}, language)}</h4>
                    <ProposalLtBands bands={replyMetrics.proposalLt.bands} language={language} />
                </div>
            </div>

            {/* --- Main Portal Grid --- */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: '2rem' }} className="mobile-grid-1">
                
                {/* Left Column: Intelligence & Data */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    
                    {/* Quick Tools Grid */}
                    <div className="glass-card" style={{ padding: '1.5rem', border: 'none', background: 'white', cursor: 'pointer' }}
                        onClick={() => setInsightPanel({
                            title: t('overview.insights.quotationStatus.title', {}, language),
                            value: String(recentQuotations.length || 0),
                            subValue: t('overview.insights.quotationStatus.subValue', {}, language),
                            analysis: t('overview.insights.quotationStatus.analysis', {}, language),
                            actions: [t('overview.insights.actions.openManageAllRfqs', {}, language), t('overview.insights.actions.filterSubmittedL123', {}, language), t('overview.insights.actions.reviewHighValuePending', {}, language)],
                            signals: []
                        })}
                    >
                        <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <div style={{ width: '4px', height: '20px', background: 'var(--accent)', borderRadius: '2px' }}></div>
                            <h3 style={{ fontSize: '1.2rem', fontWeight: '700' }}>{t('overview.platformShortcuts', {}, language)}</h3>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                            <ShortcutTile icon={<PlusCircle size={22} />} label={t('overview.shortcuts.newQuote', {}, language)} color="#4f46e5" onClick={() => navigate('/quotations')} />
                            <ShortcutTile icon={<Upload size={22} />} label={t('overview.shortcuts.importBom', {}, language)} color="#7c3aed" onClick={() => navigate('/bom')} />
                            <ShortcutTile icon={<Package size={22} />} label={t('overview.shortcuts.materialDb', {}, language)} color="#10b981" onClick={() => navigate('/materials')} />
                            <ShortcutTile icon={<Activity size={22} />} label={t('overview.shortcuts.systemAudit', {}, language)} color="#f59e0b" onClick={() => navigate('/audit')} />
                            <ShortcutTile icon={<BarChart3 size={22} />} label={t('overview.shortcuts.forecast', {}, language)} color="#ec4899" onClick={openForecastSystem} />
                        </div>
                    </div>

                    {/* Recent Quotations with Status indicators */}
                    <div className="glass-card" style={{ padding: '1.5rem', border: 'none', background: 'white' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h3 style={{ fontSize: '1.2rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <TrendingUp size={20} color="var(--accent)" /> {t('overview.quotationStatusControl', {}, language)}
                            </h3>
                            <button onClick={() => navigate('/quotations')} className="btn-text">{t('overview.manageAllRfqs', {}, language)}</button>
                        </div>
                        
                        <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        <th style={{ padding: '1rem 0.5rem', textAlign: 'left' }}>{t('overview.columns.date', {}, language)}</th>
                                        <th style={{ padding: '1rem 0.5rem', textAlign: 'left' }}>{t('overview.columns.bomPartNo', {}, language)}</th>
                                        <th style={{ padding: '1rem 0.5rem', textAlign: 'right' }}>{t('overview.columns.totalValue', {}, language)}</th>
                                        <th style={{ padding: '1rem 0.5rem', textAlign: 'center' }}>{t('overview.columns.status', {}, language)}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {recentQuotations.map(q => (
                                        <tr key={q.id} style={{ borderTop: '1px solid #f1f5f9' }} className="row-hover">
                                            <td style={{ padding: '1rem 0.5rem', color: 'var(--text-secondary)' }}>{new Date(q.timestamp).toLocaleDateString()}</td>
                                            <td style={{ padding: '1rem 0.5rem', fontWeight: '600' }}>{q.bomPartNo || '—'}</td>
                                            <td style={{ padding: '1rem 0.5rem', textAlign: 'right', fontWeight: '700', color: 'var(--text-primary)' }}>
                                                {CurrencyService.formatPrice(q.total, q.displayCurrency || 'USD')}
                                            </td>
                                            <td style={{ padding: '1rem 0.5rem', textAlign: 'center' }}>
                                                <StatusBadge status={q.status || 'draft'} language={language} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                {/* Right Column: Summaries & Insights */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    
                    {/* System Summary / Usage */}
                    <div className="glass-card" style={{ padding: '1.5rem', border: 'none', background: 'white' }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '1.5rem' }}>{t('overview.quotationBreakdown', {}, language)}</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                            <ProgressItem label={t('overview.breakdown.approved', {}, language)} value={stats.quotations ? Math.round((stats.approved / stats.quotations) * 100) : 0} color="#10b981" />
                            <ProgressItem label={t('overview.breakdown.submittedPending', {}, language)} value={stats.quotations ? Math.round((stats.pending / stats.quotations) * 100) : 0} color="#3b82f6" />
                            <ProgressItem label={t('overview.breakdown.draftInProgress', {}, language)} value={stats.quotations ? Math.round(((stats.quotations - stats.approved - stats.pending) / stats.quotations) * 100) : 0} color="#64748b" />
                        </div>
                    </div>

                    {/* Recently Cataloged Tile List */}
                    <div className="glass-card" style={{ padding: '1.5rem', border: 'none', background: 'white' }}>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <Clock size={18} color="var(--text-muted)" /> {t('overview.recentCatalog', {}, language)}
                        </h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {recentMaterials.map(m => (
                                <div key={m.id} style={{ display: 'flex', gap: '0.75rem', padding: '0.75rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #f1f5f9' }}>
                                    <div style={{ width: '40px', height: '40px', borderRadius: '8px', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #e2e8f0', color: 'var(--accent)' }}>
                                        <Package size={18} />
                                    </div>
                                    <div style={{ flex: 1, overflow: 'hidden' }}>
                                        <p style={{ fontWeight: '600', fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.partNo || m.mpn}</p>
                                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{m.vendor || t('overview.unknownVendor', {}, language)}</p>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                        <p style={{ fontWeight: '700', fontSize: '0.85rem' }}>{CurrencyService.getSymbol(m.currency || 'USD')}{Number(m.currentPrice).toLocaleString()}</p>
                                        <p style={{ fontSize: '0.65rem', color: '#10b981', fontWeight: '600' }}>{t('overview.active', {}, language)}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <style>{`
                .row-hover:hover { background: #f8fafc; cursor: pointer; }
                .btn-text { background: transparent; color: var(--accent); font-weight: 600; font-size: 0.85rem; }
                .btn-text:hover { text-decoration: underline; }
                @keyframes barGrow { from { width: 0; } to { width: var(--w); } }
            `}</style>
        </div>
    );
}

function KPICard({ icon, label, value, subValue, color, bg, graphColor, trend, onClick }) {
    return (
        <div className="glass-card" style={{ 
            padding: '1.5rem', 
            background: 'white', 
            border: 'none', 
            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)',
            transition: 'transform 0.2s',
            cursor: 'pointer',
            position: 'relative'
        }} onClick={onClick}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                <div style={{ background: bg, color: color, padding: '0.5rem', borderRadius: '10px' }}>{icon}</div>
                <div style={{ color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '700', height: 'fit-content' }}>
                    {trend}
                </div>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600', marginBottom: '0.25rem' }}>{label}</p>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <h4 style={{ fontSize: '1.8rem', fontWeight: '800', marginBottom: '0.5rem' }}>{value}</h4>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: '500' }}>{subValue}</span>
            </div>
            
            {/* Simple SVG Mini Graph for Visual Variety */}
            <svg width="100%" height="30" style={{ opacity: 0.6 }}>
                <path d="M0 20 Q 20 5, 40 15 T 80 10 T 120 20 T 160 5 T 200 15" stroke={graphColor} strokeWidth="2" fill="none" />
                <circle cx="200" cy="15" r="3" fill={graphColor} />
            </svg>
        </div>
    );
}

function ShortcutTile({ icon, label, color, onClick }) {
    return (
        <div onClick={onClick} style={{ 
            padding: '1.25rem', 
            borderRadius: '16px', 
            background: '#f8fafc', 
            border: '1px solid #f1f5f9', 
            textAlign: 'center', 
            cursor: 'pointer',
            transition: 'all 0.2s'
        }} className="shortcut-tile">
            <div style={{ color: color, marginBottom: '0.75rem', display: 'flex', justifyContent: 'center' }}>{icon}</div>
            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)' }}>{label}</span>
            <style>{`
                .shortcut-tile:hover { background: white; border-color: ${color}; transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.05); }
            `}</style>
        </div>
    );
}

function StatusBadge({ status, language }) {
    const s = status.toLowerCase();
    const isSuccess = s === 'approved';
    const isInfo = s === 'submitted';
    const isWarning = s === 'draft';

    return (
        <span style={{ 
            fontSize: '0.7rem', 
            fontWeight: '700', 
            textTransform: 'uppercase', 
            padding: '0.25rem 0.6rem', 
            borderRadius: '100px',
            background: isSuccess ? '#ecfdf5' : isInfo ? '#eff6ff' : isWarning ? '#fffbeb' : '#fef2f2',
            color: isSuccess ? '#059669' : isInfo ? '#2563eb' : isWarning ? '#d97706' : '#dc2626',
            border: `1px solid ${isSuccess ? '#10b98122' : isInfo ? '#3b82f622' : isWarning ? '#f59e0b22' : '#ef444422'}`
        }}>
            {t(`status.${s}`, {}, language)}
        </span>
    );
}

function ProgressItem({ label, value, color }) {
    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.75rem', fontWeight: '600' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                <span>{value}%</span>
            </div>
            <div style={{ height: '6px', background: '#f1f5f9', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{ 
                    width: `${value}%`, 
                    height: '100%', 
                    background: color, 
                    borderRadius: '10px',
                    transition: 'width 1s ease-out'
                }}></div>
            </div>
        </div>
    );
}

function MetricChip({ label, value, sub }) {
    return (
        <div style={{ padding: '0.75rem 0.9rem', border: '1px solid #e5e7eb', borderRadius: '12px', background: '#fbfdff' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.2rem', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>{sub}</div>
        </div>
    );
}

function ReplyMonthlyChart({ rows, language }) {
    const maxTotal = Math.max(1, ...rows.map((r) => r.total));
    const points = rows.map((r, idx) => {
        const x = rows.length <= 1 ? 0 : (idx / (rows.length - 1)) * 100;
        const y = 100 - Math.max(0, Math.min(100, r.winRate));
        return `${x},${y}`;
    }).join(' ');

    return (
        <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: '620px' }}>
                <div style={{ height: '210px', display: 'flex', alignItems: 'end', gap: '8px', padding: '0 4px' }}>
                    {rows.map((m) => {
                        const h = (m.total / maxTotal) * 160;
                        const wonH = m.total ? (m.won / m.total) * h : 0;
                        const lostH = m.total ? (m.lost / m.total) * h : 0;
                        const pendingH = m.total ? (m.pending / m.total) * h : 0;
                        return (
                            <div key={m.month} style={{ width: '44px', textAlign: 'center', position: 'relative' }}>
                                <div style={{ height: '170px', display: 'flex', alignItems: 'end', justifyContent: 'center' }}>
                                    <div style={{ width: '28px', height: `${h}px`, borderRadius: '6px 6px 0 0', overflow: 'hidden', border: '1px solid #dbe4ef', background: '#eef2f7' }}>
                                        <div style={{ height: `${wonH}px`, background: '#f59e0b' }} />
                                        <div style={{ height: `${lostH}px`, background: '#38bdf8' }} />
                                        <div style={{ height: `${pendingH}px`, background: '#1d4ed8' }} />
                                    </div>
                                </div>
                                <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{m.month.slice(2)}</div>
                            </div>
                        );
                    })}
                </div>
                <div style={{ position: 'relative', marginTop: '-182px', height: '170px', pointerEvents: 'none', padding: '0 18px' }}>
                    <svg width="100%" height="170" viewBox="0 0 100 100" preserveAspectRatio="none">
                        <polyline fill="none" stroke="#84cc16" strokeWidth="1.2" points={points} vectorEffect="non-scaling-stroke" />
                    </svg>
                </div>
                <div style={{ display: 'flex', gap: '0.8rem', marginTop: '0.6rem', fontSize: '0.72rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                    <LegendDot color="#f59e0b" label={t('overview.legend.won', {}, language)} />
                    <LegendDot color="#38bdf8" label={t('overview.legend.lost', {}, language)} />
                    <LegendDot color="#1d4ed8" label={t('overview.legend.pending', {}, language)} />
                    <LegendDot color="#84cc16" label={t('overview.legend.winRate', {}, language)} />
                </div>
            </div>
        </div>
    );
}

function OutcomeDonut({ outcome, language }) {
    const { wonPct = 0, lostPct = 0, pendingPct = 0 } = outcome || {};
    const donutStyle = {
        width: '170px',
        height: '170px',
        borderRadius: '50%',
        background: `conic-gradient(#f59e0b 0 ${wonPct}%, #38bdf8 ${wonPct}% ${wonPct + lostPct}%, #e5e7eb ${wonPct + lostPct}% 100%)`,
        margin: '0 auto',
        position: 'relative'
    };
    return (
        <div>
            <div style={donutStyle}>
                <div style={{ position: 'absolute', inset: '24px', borderRadius: '50%', background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{t('overview.legend.pending', {}, language)}</div>
                    <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{pendingPct}%</div>
                </div>
            </div>
            <div style={{ marginTop: '0.8rem', display: 'grid', gap: '0.25rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <LegendDot color="#f59e0b" label={t('overview.outcome.wonPct', { value: wonPct }, language)} />
                <LegendDot color="#38bdf8" label={t('overview.outcome.lostPct', { value: lostPct }, language)} />
                <LegendDot color="#e5e7eb" label={t('overview.outcome.pendingPct', { value: pendingPct }, language)} />
            </div>
        </div>
    );
}

function LegendDot({ color, label }) {
    return (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <span style={{ width: '9px', height: '9px', borderRadius: '999px', background: color, display: 'inline-block' }} />
            <span>{label}</span>
        </div>
    );
}

function ProposalLtBands({ bands, language }) {
    const total = (bands?.lt2w || 0) + (bands?.w2to3 || 0) + (bands?.w3to4 || 0) + (bands?.gt4w || 0);
    const pct = (v) => total ? Math.round((v / total) * 100) : 0;
    const rows = [
        { key: 'lt2w', label: t('overview.ltBands.lt2w', {}, language), color: '#93c5fd', value: bands?.lt2w || 0 },
        { key: 'w2to3', label: t('overview.ltBands.w2to3', {}, language), color: '#60a5fa', value: bands?.w2to3 || 0 },
        { key: 'w3to4', label: t('overview.ltBands.w3to4', {}, language), color: '#f59e0b', value: bands?.w3to4 || 0 },
        { key: 'gt4w', label: t('overview.ltBands.gt4w', {}, language), color: '#ef4444', value: bands?.gt4w || 0 }
    ];
    return (
        <div style={{ display: 'grid', gap: '0.55rem' }}>
            {rows.map((r) => (
                <div key={r.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.2rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ width: '9px', height: '9px', borderRadius: '999px', background: r.color, display: 'inline-block' }} />
                            <span>{r.label}</span>
                        </div>
                        <span>{r.value} ({pct(r.value)}%)</span>
                    </div>
                    <div style={{ height: '7px', borderRadius: '999px', background: '#eef2f7', overflow: 'hidden' }}>
                        <div style={{ width: `${pct(r.value)}%`, height: '100%', background: r.color }} />
                    </div>
                </div>
            ))}
        </div>
    );
}
