import { useState, useEffect, useMemo } from 'react';
import { StorageService } from '../services/StorageService';
import { AuditService } from '../services/AuditService';
import { RoleService } from '../services/RoleService';
import { CurrencyService } from '../services/CurrencyService';
import { BOMService } from '../services/BOMService';
import { MaterialService } from '../services/MaterialService';
import { recordInteraction } from '../services/latencyMetricsService';
import { api } from '../services/api';
import { QuoteVersionService } from '../services/QuoteVersionService';
import { CustomerInteractionService } from '../services/CustomerInteractionService';
import { IntegrationHubService } from '../services/IntegrationHubService';
import { PricingService } from '../services/PricingService';
import { OpsReliabilityService } from '../services/OpsReliabilityService';
import { AIProductivityService } from '../services/AIProductivityService';
import { QuoteGenerationService } from '../services/QuoteGenerationService';
import { QuoteGovernanceService } from '../services/QuoteGovernanceService';
import { InteractionInsightsService } from '../services/InteractionInsightsService';
import { SUBFEATURE_TABS, SUBFEATURE_ACTIONS } from '../services/SubfeatureCatalogService';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { Search, FileText, ArrowRightLeft, Trash2, Calendar, Edit3, X, CheckCircle, Clock, XCircle, AlertCircle, TrendingUp, TrendingDown, CheckSquare, Square, Download, Plus, RefreshCw } from 'lucide-react';
import BOMTable from '../components/BOMTable';
import RFQCompareModal from '../components/RFQCompareModal';
import * as XLSX from 'xlsx';

const LEGACY_SUBMITTED_STATUSES = new Set(['submitted', 'pending', 'submitted_l1', 'submitted_l2', 'submitted_l3']);
const STATUS_TABS = [
    { labelKey: 'status.all', key: 'all' },
    { labelKey: 'status.draft', key: 'draft' },
    { labelKey: 'status.submittedL1', key: 'submitted_l1' },
    { labelKey: 'status.submittedL2', key: 'submitted_l2' },
    { labelKey: 'status.submittedL3', key: 'submitted_l3' },
    { labelKey: 'status.approved', key: 'approved' },
    { labelKey: 'status.rejected', key: 'rejected' }
];

const normalizeStatus = (status) => {
    const s = String(status || 'draft').toLowerCase();
    if (s === 'submitted' || s === 'pending') return 'submitted_l1';
    return s;
};

const isPendingStatus = (status) => LEGACY_SUBMITTED_STATUSES.has(String(status || '').toLowerCase());

const formatStatusLabel = (status, language) => {
    const s = normalizeStatus(status);
    if (s === 'submitted_l1') return t('status.submittedL1', {}, language);
    if (s === 'submitted_l2') return t('status.submittedL2', {}, language);
    if (s === 'submitted_l3') return t('status.submittedL3', {}, language);
    if (s === 'approved') return t('status.approved', {}, language);
    if (s === 'rejected') return t('status.rejected', {}, language);
    return t('status.draft', {}, language);
};

const nextWorkflowStatus = (status) => {
    const s = normalizeStatus(status);
    if (s === 'draft') return 'submitted_l1';
    if (s === 'submitted_l1') return 'submitted_l2';
    if (s === 'submitted_l2') return 'submitted_l3';
    if (s === 'submitted_l3') return 'approved';
    return null;
};

const getTransitionLabel = (targetStatus, language) => {
    if (targetStatus === 'submitted_l1') return t('quotation.transition.sendL1', {}, language);
    if (targetStatus === 'submitted_l2') return t('quotation.transition.reviewL2', {}, language);
    if (targetStatus === 'submitted_l3') return t('quotation.transition.reviewL3', {}, language);
    if (targetStatus === 'approved') return t('quotation.transition.approve', {}, language);
    if (targetStatus === 'rejected') return t('quotation.transition.reject', {}, language);
    return targetStatus;
};

const computeStatusCountsFromList = (rows = []) => {
    const normalized = rows.map((r) => normalizeStatus(r.status));
    return {
        total: rows.length,
        draft: normalized.filter((s) => s === 'draft').length,
        submitted_l1: normalized.filter((s) => s === 'submitted_l1').length,
        submitted_l2: normalized.filter((s) => s === 'submitted_l2').length,
        submitted_l3: normalized.filter((s) => s === 'submitted_l3').length,
        submitted: normalized.filter((s) => s === 'submitted_l1' || s === 'submitted_l2' || s === 'submitted_l3').length,
        approved: normalized.filter((s) => s === 'approved').length,
        rejected: normalized.filter((s) => s === 'rejected').length,
    };
};

export default function QuotationManagement() {
    const MAX_COMPARE_RFQS = 5;
    const { user } = useAuth();
    const { language } = useLanguage();
    const [rfqs, setRfqs] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [compareKeys, setCompareKeys] = useState([]);
    const [showCompareModal, setShowCompareModal] = useState(false);
    const [editingRfq, setEditingRfq] = useState(null);
    const [creatingNew, setCreatingNew] = useState(false);
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [statusFilter, setStatusFilter] = useState('all');
    const [statusCounts, setStatusCounts] = useState({ total: 0, draft: 0, submitted_l1: 0, submitted_l2: 0, submitted_l3: 0, submitted: 0, approved: 0, rejected: 0 });
    const [sortBy, setSortBy] = useState('date-desc');
    const [compareCurrency, setCompareCurrency] = useState('JPY');
    const [loading, setLoading] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [statusActionMessage, setStatusActionMessage] = useState('');
    const [statusActionType, setStatusActionType] = useState('info');
    const [activeSubfeature, setActiveSubfeature] = useState('intake');
    const [subfeatureResult, setSubfeatureResult] = useState(null);
    const [subfeatureLoading, setSubfeatureLoading] = useState(false);
    const [subfeatureLatencyMs, setSubfeatureLatencyMs] = useState(null);
    const currentRate = CurrencyService.getCurrentRate();
    const compareRate = currentRate.rate;
    const statusLabel = (status) => t(`status.${normalizeStatus(status)}`, {}, language);

    const perms = user?.permissions || {};
    const canEdit = perms.canEditRFQ;
    const canDelete = perms.canDeleteRFQ;
    const canChangeStatus = user?.role === 'admin'
        || perms.canApproveLevel1
        || perms.canApproveLevel2
        || perms.canApproveLevel3
        || perms.canFinalizeApproval
        || perms.canRejectRFQ;

    useEffect(() => { refreshList(); }, []);

    const refreshList = async () => {
        const startedAt = performance.now();
        setLoading(true);
        try {
            const data = await StorageService.getRFQs();
            setRfqs(data);
            setStatusCounts(computeStatusCountsFromList(data || []));
        } catch (err) {
            console.error('Failed to refresh list:', err);
        } finally {
            recordInteraction('rfq.list.refresh', performance.now() - startedAt);
            setLoading(false);
            setSelectedIds(new Set());
            setCompareKeys([]);
            setShowCompareModal(false);
        }
    };

    // Robust date parsing for localized strings like "2026/2/28 下午1:00:00"
    const parseDate = (dateStr) => {
        if (!dateStr) return 0;
        const d = new Date(dateStr).getTime();
        if (!isNaN(d)) return d;

        const isPM = dateStr.includes('下午') || dateStr.toLowerCase().includes('pm');
        const isAM = dateStr.includes('上午') || dateStr.toLowerCase().includes('am');
        const nums = dateStr.match(/\d+/g);
        if (nums && nums.length >= 3) {
            let [y, m, dNum, h = 0, min = 0, sec = 0] = nums.map(Number);
            if (y < 100) y += 2000;
            // MM/DD/YYYY handling heuristic (if first number < 13 but month isn't)
            if (m > 12 && y < 31 && dNum > 1000) { const temp = y; y = dNum; dNum = temp; }
            if (isPM && h < 12) h += 12;
            if (isAM && h === 12) h = 0;
            return new Date(y, m - 1, dNum, h, min, sec).getTime();
        }
        return 0;
    };

    // Filter & Sort
    const filteredRfqs = rfqs.filter(r => {
        const matchSearch = r.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (r.bomPartNo || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            r.version.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (r.createdBy || '').toLowerCase().includes(searchTerm.toLowerCase());
        const normalized = normalizeStatus(r.status);
        const wanted = statusFilter.toLowerCase();
        const matchStatus = statusFilter === 'all' || normalized === wanted;
        return matchSearch && matchStatus;
    }).sort((a, b) => {
        if (sortBy === 'date-desc') {
            const timeA = parseDate(a.timestamp);
            const timeB = parseDate(b.timestamp);
            if (timeB !== timeA) return timeB - timeA;
            return b.id.localeCompare(a.id) || b.version.localeCompare(a.version);
        }
        if (sortBy === 'date-asc') {
            const timeA = parseDate(a.timestamp);
            const timeB = parseDate(b.timestamp);
            if (timeA !== timeB) return timeA - timeB;
            return a.id.localeCompare(b.id) || a.version.localeCompare(b.version);
        }
        if (sortBy === 'id-asc') return a.id.localeCompare(b.id) || a.version.localeCompare(b.version);
        if (sortBy === 'id-desc') return b.id.localeCompare(a.id) || b.version.localeCompare(a.version);
        if (sortBy === 'price-desc') return b.total - a.total;
        if (sortBy === 'price-asc') return a.total - b.total;
        return 0;
    });

    // Bulk Actions
    const toggleSelect = (idVerStr) => {
        const next = new Set(selectedIds);
        if (next.has(idVerStr)) next.delete(idVerStr);
        else next.add(idVerStr);
        setSelectedIds(next);
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === filteredRfqs.length) setSelectedIds(new Set());
        else setSelectedIds(new Set(filteredRfqs.map(r => `${r.id}::${r.version}`)));
    };

    const getStatusChangeOptions = () => {
        const opts = [];
        if (perms.canApproveLevel1 || user?.role === 'admin') opts.push({ value: 'submitted_l1', label: t('quotation.transition.sendL1', {}, language) });
        if (perms.canApproveLevel2 || user?.role === 'admin') opts.push({ value: 'submitted_l2', label: t('quotation.transition.reviewL2', {}, language) });
        if (perms.canApproveLevel3 || user?.role === 'admin') opts.push({ value: 'submitted_l3', label: t('quotation.transition.reviewL3', {}, language) });
        if (perms.canFinalizeApproval || user?.role === 'admin') opts.push({ value: 'approved', label: t('status.approved', {}, language) });
        if (perms.canRejectRFQ || user?.role === 'admin') opts.push({ value: 'rejected', label: t('status.rejected', {}, language) });
        return opts;
    };

    const handleBatchStatus = async (newStatus) => {
        const startedAt = performance.now();
        if (selectedIds.size === 0) return;
        const selections = Array.from(selectedIds).map(idVer => {
            const [id, version] = idVer.split('::');
            return { id, version };
        });
        try {
            await StorageService.batchUpdateStatus(selections, newStatus, {
                name: user?.name,
                role: user?.role,
                permissions: user?.permissions || {}
            });
            const sIds = Array.from(selectedIds);
            AuditService.logAction(user?.name, 'BATCH_UPDATE_STATUS', newStatus, `Updated ${sIds.length} quotations to ${newStatus}`);
            setStatusActionType('success');
            setStatusActionMessage(`Updated ${sIds.length} quotation(s) to ${newStatus}.`);
            await refreshList();
        } catch (err) {
            setStatusActionType('error');
            setStatusActionMessage(err?.message || t('quotation.statusTransitionFailed', {}, language));
        } finally {
            recordInteraction('rfq.batch.statusChange', performance.now() - startedAt);
            setTimeout(() => setStatusActionMessage(''), 4000);
        }
    };

    const canActOnTargetStatus = (targetStatus) => {
        if (user?.role === 'admin') return true;
        if (targetStatus === 'submitted_l1') return !!perms.canApproveLevel1;
        if (targetStatus === 'submitted_l2') return !!perms.canApproveLevel2;
        if (targetStatus === 'submitted_l3') return !!perms.canApproveLevel3;
        if (targetStatus === 'approved') return !!perms.canFinalizeApproval;
        if (targetStatus === 'rejected') return !!perms.canRejectRFQ;
        return false;
    };

    const getRowStatusActions = (rfq) => {
        const actions = [];
        const nextStatus = nextWorkflowStatus(rfq.status);
        if (nextStatus && canActOnTargetStatus(nextStatus)) {
            actions.push({ value: nextStatus, label: getTransitionLabel(nextStatus, language) });
        }
        if (canActOnTargetStatus('rejected')) {
            const current = normalizeStatus(rfq.status);
            if (!['approved', 'rejected', 'closed'].includes(current)) {
                actions.push({ value: 'rejected', label: getTransitionLabel('rejected', language) });
            }
        }
        return actions;
    };

    const handleRowStatusChange = async (rfq, newStatus) => {
        try {
            await StorageService.updateRFQStatus(rfq.id, rfq.version, newStatus, {
                name: user?.name,
                role: user?.role,
                permissions: user?.permissions || {}
            });
            AuditService.logAction(user?.name, 'UPDATE_RFQ_STATUS', `${rfq.id}::${rfq.version}`, `Status -> ${newStatus}`);
            setStatusActionType('success');
            setStatusActionMessage(`${rfq.id} ${rfq.version} updated to ${newStatus}.`);
            await refreshList();
        } catch (err) {
            setStatusActionType('error');
            setStatusActionMessage(err?.message || t('quotation.statusTransitionFailed', {}, language));
        } finally {
            setTimeout(() => setStatusActionMessage(''), 4000);
        }
    };

    const handleBatchDelete = () => {
        if (selectedIds.size === 0) return;
        setShowDeleteConfirm(true);
    };

    const executeBatchDelete = async () => {
        const selections = Array.from(selectedIds).map(idVer => {
            const [id, version] = idVer.split('::');
            return { id, version };
        });
        await StorageService.batchDelete(selections);
        AuditService.logAction(user?.name, 'BATCH_DELETE_RFQ', 'Multiple', `Deleted ${selectedIds.size} quotations`);
        setShowDeleteConfirm(false);
        await refreshList();
    };

    const compareList = useMemo(
        () => compareKeys.map((key) => rfqs.find((r) => `${r.id}::${r.version}` === key)).filter(Boolean),
        [compareKeys, rfqs]
    );
    const baselineCompareKey = compareKeys[0] || null;

    // Compare
    const toggleCompare = (rfq) => {
        const key = `${rfq.id}::${rfq.version}`;
        setCompareKeys((prev) => {
            if (prev.includes(key)) return prev.filter((k) => k !== key);
            if (prev.length >= MAX_COMPARE_RFQS) {
                setStatusActionType('error');
                setStatusActionMessage(t('quotation.compareMaxFive', {}, language));
                setTimeout(() => setStatusActionMessage(''), 3000);
                return prev;
            }
            return [...prev, key];
        });
    };

    const handleExportSummary = async () => {
        if (filteredRfqs.length === 0) return;
        const rows = filteredRfqs.map(r => ({
            'RFQ ID': r.id, 'Version': r.version, 'BOM Part No': r.bomPartNo || '',
            'Status': (r.status || 'draft').toUpperCase(), 'Date': r.timestamp,
            'FX Rate (USD/JPY)': r.exchangeRateSnapshot?.rate || '',
            'Items': r.items.length, 'Total': r.total, 'Currency': r.displayCurrency || 'USD',
            'Created By': r.createdBy || 'Unknown'
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Quotations');

        const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `Quotations_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`;

        try {
            if (window.showSaveFilePicker) {
                const handle = await window.showSaveFilePicker({
                    suggestedName: fileName,
                    types: [{ description: 'Excel Workbook', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } }]
                });
                const writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
            } else {
                throw new Error('Fallback');
            }
        } catch (err) {
            if (err.name !== 'AbortError') {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.style.display = 'none';
                a.href = url;
                a.download = fileName;
                document.body.appendChild(a);
                a.click();
                setTimeout(() => { document.body.removeChild(a); window.URL.revokeObjectURL(url); }, 3000);
            }
        }
    };

    const handleGenerateDummyQuotations = async () => {
        if (!canEdit) return;
        setLoading(true);
        try {
            const [boms, materials] = await Promise.all([
                BOMService.getAll().catch(() => []),
                MaterialService.getAll().catch(() => []),
            ]);
            const listBoms = Array.isArray(boms) ? boms : [];
            const listMaterials = Array.isArray(materials) ? materials : [];

            for (let i = 0; i < 10; i++) {
                const id = await StorageService.getNextId();
                const bom = listBoms.length ? listBoms[i % listBoms.length] : null;
                let items = (bom?.items || []).slice(0, 8).map((item, idx) => {
                    const qty = Number(item.qty) || 1;
                    const unitPrice = Number(item.unitPrice) || Number((Math.random() * 5 + 0.2).toFixed(2));
                    return {
                        id: Date.now() + i * 100 + idx,
                        level: item.level || 1,
                        altGroup: item.altGroup || null,
                        partNo: item.partNo || `DUMMY-PN-${i + 1}-${idx + 1}`,
                        mpn: item.mpn || '',
                        description: item.description || `Dummy Item ${idx + 1}`,
                        qty,
                        unitPrice,
                        currency: item.currency || 'USD',
                        total: Number((qty * unitPrice).toFixed(4)),
                        remark: 'dummy',
                    };
                });

                if (!items.length) {
                    items = listMaterials.slice(i, i + 4).map((m, idx) => {
                        const qty = idx + 1;
                        const unitPrice = Number(m.currentPrice) || Number(m.current_price) || Number((Math.random() * 8 + 0.2).toFixed(2));
                        return {
                            id: Date.now() + i * 100 + idx,
                            level: 1,
                            altGroup: null,
                            partNo: m.atjPartNo || m.atj_part_no || m.partNo || m.part_no || `MAT-${i + 1}-${idx + 1}`,
                            mpn: m.mpn || '',
                            description: m.description || `Material ${idx + 1}`,
                            qty,
                            unitPrice,
                            currency: m.currency || 'USD',
                            total: Number((qty * unitPrice).toFixed(4)),
                            remark: 'dummy',
                        };
                    });
                }

                if (!items.length) {
                    items = [
                        { id: Date.now() + i, level: 1, altGroup: null, partNo: `R-${i + 1}`, mpn: '', description: 'Resistor', qty: 10, unitPrice: 0.05, currency: 'USD', total: 0.5, remark: 'dummy' },
                        { id: Date.now() + i + 1000, level: 1, altGroup: null, partNo: `C-${i + 1}`, mpn: '', description: 'Capacitor', qty: 5, unitPrice: 0.12, currency: 'USD', total: 0.6, remark: 'dummy' }
                    ];
                }

                const total = items.reduce((s, it) => s + (Number(it.total) || 0), 0);
                await StorageService.saveRFQ({
                    id,
                    bomPartNo: bom?.topPartNo || bom?.top_part_no || bom?.id || `ASSY-DUMMY-${i + 1}`,
                    bomDescription: bom?.description || `Dummy quotation ${i + 1}`,
                    version: 'V1',
                    timestamp: new Date().toLocaleString(),
                    displayCurrency: 'USD',
                    exchangeRateSnapshot: await CurrencyService.fetchTodayUsdJpyRate(),
                    items,
                    total,
                    status: i < 3 ? 'draft' : i < 7 ? 'submitted_l1' : 'approved',
                    createdBy: user?.name || 'System',
                    savedBy: user?.name || 'System'
                });
            }

            setStatusActionType('success');
            setStatusActionMessage('Created 10 dummy quotations.');
            await refreshList();
        } catch (err) {
            console.error('Generate dummy quotations failed:', err);
            setStatusActionType('error');
            setStatusActionMessage(err?.message || t('quotation.failedCreateDummy', {}, language));
        } finally {
            setLoading(false);
            setTimeout(() => setStatusActionMessage(''), 4000);
        }
    };

    const getStatusStyle = (status) => {
        switch (status?.toLowerCase()) {
            case 'approved': return { bg: 'rgba(34,197,94,0.1)', color: '#22c55e', icon: <CheckCircle size={14} /> };
            case 'rejected': return { bg: 'rgba(239,68,68,0.1)', color: '#ef4444', icon: <XCircle size={14} /> };
            case 'submitted_l1': return { bg: 'rgba(59,130,246,0.1)', color: '#3b82f6', icon: <Clock size={14} /> };
            case 'submitted_l2': return { bg: 'rgba(79,70,229,0.1)', color: '#4f46e5', icon: <Clock size={14} /> };
            case 'submitted_l3': return { bg: 'rgba(124,58,237,0.12)', color: '#7c3aed', icon: <Clock size={14} /> };
            default: return { bg: 'var(--secondary)', color: 'var(--text-secondary)', icon: <Edit3 size={14} /> }; // draft
        }
    };

    // ─── Status Tabs ──────────────────────────────────
    const renderStatusTabs = () => {
        return (
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', overflowX: 'auto', paddingBottom: '0.2rem' }}>
                {STATUS_TABS.map(tab => {
                    const count = tab.key === 'all' ? statusCounts.total : statusCounts[tab.key] || 0;
                    return (
                        <button
                            key={tab.key}
                            onClick={() => setStatusFilter(tab.key)}
                            style={{
                                padding: '0.5rem 1rem', borderRadius: '100px', fontSize: '0.85rem', fontWeight: '600',
                                border: statusFilter === tab.key ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                                background: statusFilter === tab.key ? 'var(--accent)' : 'var(--glass-bg)',
                                color: statusFilter === tab.key ? 'white' : 'var(--text-secondary)',
                                cursor: 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '0.5rem',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            {t(tab.labelKey, {}, language)}
                            <span style={{
                                background: statusFilter === tab.key ? 'rgba(255,255,255,0.2)' : 'var(--secondary)',
                                padding: '0.1rem 0.4rem', borderRadius: '100px', fontSize: '0.7rem'
                            }}>
                                {count}
                            </span>
                        </button>
                    );
                })}
            </div>
        );
    };

    const renderSubfeatureTabs = () => (
        <div className="glass-card" style={{ padding: '0.9rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {SUBFEATURE_TABS.map((tab) => (
                    <button
                        key={tab.key}
                        onClick={() => setActiveSubfeature(tab.key)}
                        style={{
                            padding: '0.45rem 0.8rem',
                            borderRadius: '999px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: activeSubfeature === tab.key ? '1px solid var(--accent)' : '1px solid var(--glass-border)',
                            background: activeSubfeature === tab.key ? 'var(--accent-subtle)' : 'var(--secondary)',
                            color: activeSubfeature === tab.key ? 'var(--accent)' : 'var(--text-secondary)',
                            cursor: 'pointer',
                        }}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>
        </div>
    );

    const renderSubfeaturePanel = () => (
        <div className="glass-card" style={{ padding: '1rem 1.25rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <div>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        {t('quotation.subLevelFeature', {}, language)}
                    </p>
                    <h3 style={{ margin: '0.25rem 0 0', fontSize: '1rem' }}>
                        {SUBFEATURE_TABS.find((tab) => tab.key === activeSubfeature)?.label}
                    </h3>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: '999px', padding: '0.3rem 0.6rem' }}>
                    {t('quotation.integratedChild', {}, language)}
                </span>
            </div>
            <div style={{ marginTop: '0.9rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {(SUBFEATURE_ACTIONS[activeSubfeature] || []).map((action) => (
                    <button
                        key={action.key}
                        onClick={SUBFEATURE_ACTION_HANDLERS[action.key]}
                        className="btn-secondary"
                        disabled={subfeatureLoading}
                    >
                        {action.label}
                    </button>
                ))}
            </div>
            <div style={{ marginTop: '0.8rem', padding: '0.75rem', borderRadius: '10px', background: 'var(--secondary)', border: '1px solid var(--glass-border)', minHeight: '58px' }}>
                <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Child-layer response
                </p>
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.84rem', color: subfeatureResult?.ok === false ? '#dc2626' : 'var(--text-primary)', fontWeight: 600 }}>
                    {subfeatureLoading ? t('quotation.running', {}, language) : (subfeatureResult?.message || t('quotation.noActionYet', {}, language))}
                </p>
                <p style={{ margin: '0.35rem 0 0', fontSize: '0.76rem', color: subfeatureLatencyMs !== null && subfeatureLatencyMs > 500 ? '#dc2626' : 'var(--text-muted)' }}>
                    {subfeatureLatencyMs !== null ? t('quotation.latencyMs', { ms: subfeatureLatencyMs }, language) : t('quotation.latencyNa', {}, language)}
                </p>
            </div>
        </div>
    );

    const handleSubfeatureAction = async (label, task) => {
        const startedAt = performance.now();
        setSubfeatureLoading(true);
        try {
            const data = await task();
            setSubfeatureResult({ ok: true, message: `${label} OK`, data });
        } catch (err) {
            setSubfeatureResult({ ok: false, message: `${label} failed: ${err?.message || 'Unknown error'}` });
        } finally {
            const elapsed = Math.round(performance.now() - startedAt);
            setSubfeatureLatencyMs(elapsed);
            setSubfeatureLoading(false);
            recordInteraction(`subfeature.${label}`, elapsed);
        }
    };

    const runIntakeValidation = async () => handleSubfeatureAction('intake.validation', async () => {
        const res = await api.rfqIntake.validate({
            customer: 'Demo Customer',
            partNo: 'PART-001',
            quantity: 1200,
            dueDate: new Date().toISOString(),
            currency: 'USD',
        });
        return res?.data || res;
    });

    const runDuplicateDetection = async () => handleSubfeatureAction('intake.duplicate', async () => {
        const res = await api.rfqIntake.detectDuplicate({
            customer: 'Demo Customer',
            partNo: 'PART-001',
            dueDate: new Date().toISOString(),
        });
        return res?.data || res;
    });

    const runEmailParse = async () => handleSubfeatureAction('intake.emailParse', async () => {
        const res = await api.rfqIntake.emailParse({
            subject: 'RFQ customer: Demo Customer urgent request',
            body: 'part: PART-001 qty: 1200',
        });
        return res?.data || res;
    });

    const runAttachmentVault = async () => handleSubfeatureAction('intake.attachmentVault', async () => {
        const res = await api.rfqIntake.attachmentVault({
            files: [
                { name: 'spec.pdf', size: 20480 },
                { name: 'bom.xlsx', size: 10240 },
            ],
        });
        return res?.data || res;
    });

    const runBatchImportSimulate = async () => handleSubfeatureAction('intake.batchImport', async () => {
        const res = await api.rfqIntake.batchImportSimulate({
            rows: [
                { customer: 'Demo A', partNo: 'A-001', quantity: 100 },
                { customer: 'Demo B', partNo: 'B-002', quantity: 0 },
                { customer: 'Demo C', partNo: 'C-003', quantity: 500 },
            ],
        });
        return res?.data || res;
    });

    const runPricingSimulation = async () => handleSubfeatureAction('pricing.simulate', async () => {
        const res = await api.pricing.simulate({
            items: [{ qty: 100, unitPrice: 1.2 }, { qty: 8, unitPrice: 12.5 }],
            fxRate: 1,
            marginFloorPct: 10,
        });
        return res?.data || res;
    });

    const runComplianceCheck = async () => handleSubfeatureAction('compliance.check', async () => {
        const res = await api.compliance.anomalyCheck({
            marginPct: 8,
            amount: 140000,
            floor: 10,
            highValue: 100000,
        });
        return res?.data || res;
    });

    const runOpsSnapshot = async () => handleSubfeatureAction('ops.snapshot', async () => {
        const res = await api.ops.healthSnapshot();
        return res?.data || res;
    });

    const runOpsTimeline = async () => handleSubfeatureAction('ops.e2eTimeline', async () => {
        const res = await api.ops.e2eTimeline({ quoteId: rfqs?.[0]?.id || 'DEMO-RFQ' });
        return res?.data || res;
    });

    const runRetryCompensationCheck = async () => handleSubfeatureAction('ops.retryCompensation', async () => {
        const res = await api.ops.retryCompensationCheck({ hasPartialWrite: true, compensationAvailable: true });
        return res?.data || res;
    });

    const runUatSandboxStatus = async () => handleSubfeatureAction('ops.uatSandbox', async () => {
        const res = await api.ops.uatSandboxStatus();
        return res?.data || res;
    });

    const runQuoteDiffCheck = async () => handleSubfeatureAction('quote.versionDiff', async () => {
        const base = { version: 'V1', items: [{ partNo: 'A', qty: 1, unitPrice: 10 }] };
        const next = { version: 'V2', items: [{ partNo: 'A', qty: 2, unitPrice: 10 }, { partNo: 'B', qty: 1, unitPrice: 3 }] };
        return QuoteVersionService.compareVersions(base, next);
    });

    const runQuotePreview = async () => handleSubfeatureAction('quote.preview', async () => QuoteGenerationService.previewQuote({
        template: 'standard',
        currency: 'USD',
        items: [{ qty: 10, unitPrice: 1.5 }, { qty: 3, unitPrice: 12 }],
    }));

    const runQuoteValidityCheck = async () => handleSubfeatureAction('quote.validityCheck', async () => QuoteGenerationService.checkValidity({
        validUntil: new Date(Date.now() + 3 * 86400000).toISOString(),
    }));

    const runQuoteApprovalLock = async () => handleSubfeatureAction('quote.approvalLock', async () => QuoteGenerationService.checkApprovalLock({
        status: rfqs?.[0]?.status || 'draft',
    }));

    const runQuoteWatermark = async () => handleSubfeatureAction('quote.watermark', async () => QuoteGovernanceService.secureExportWatermark({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        version: rfqs?.[0]?.version || 'V1',
    }));

    const runQuoteRetentionPolicy = async () => handleSubfeatureAction('quote.retentionPolicy', async () => QuoteGovernanceService.retentionPolicyCheck({
        createdAt: rfqs?.[0]?.timestamp || new Date(Date.now() - 120 * 86400000).toISOString(),
        keepDays: 365,
    }));

    const runCustomerViewRules = async () => handleSubfeatureAction('quote.customerViewRules', async () => QuoteGovernanceService.customerViewRules({
        customerTier: 'standard',
    }));

    const runInteractionEvent = async () => handleSubfeatureAction('interaction.event', async () => {
        const event = CustomerInteractionService.createEvent('followup_sent', {
            quoteId: 'DEMO-RFQ',
            note: 'Follow-up mail sent from sub-layer action',
        });
        const res = await api.customerInteractions.create(event);
        return res?.data || res;
    });

    const runIntegrationDrySync = async () => handleSubfeatureAction('integration.drySync', async () => {
        const report = await IntegrationHubService.runDrySync({
            quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
            version: rfqs?.[0]?.version || 'V1',
        });
        return { okCount: Object.values(report).filter((x) => x.ok).length, report };
    });

    const runCrmSync = async () => handleSubfeatureAction('integration.crmSync', async () => IntegrationHubService.runCrmSync({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        source: 'quotation_ui',
    }));

    const runErpSync = async () => handleSubfeatureAction('integration.erpSync', async () => IntegrationHubService.runErpSync({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        version: rfqs?.[0]?.version || 'V1',
    }));

    const runQuoteToSo = async () => handleSubfeatureAction('integration.quoteToSo', async () => IntegrationHubService.runQuoteToSo({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        approvedBy: user?.name || 'system',
    }));

    const runBiExport = async () => handleSubfeatureAction('integration.biExport', async () => IntegrationHubService.runBiExport({
        range: 'last_30_days',
        format: 'csv',
    }));

    const runApprovalTransitionCheck = async () => handleSubfeatureAction('approval.transition', async () => {
        const current = rfqs?.[0]?.status || 'draft';
        const res = await api.workflow.allowedTransitions({ currentStatus: current });
        return res?.data || res;
    });

    const runEscalationCheck = async () => handleSubfeatureAction('approval.escalation', async () => {
        const sample = rfqs?.[0] || { status: 'submitted_l1', timestamp: new Date(Date.now() - 30 * 3600000).toISOString() };
        const res = await api.workflow.escalationCheck({ status: sample.status, timestamp: sample.timestamp, thresholdHours: 24 });
        return res?.data || res;
    });

    const runApprovalMatrix = async () => handleSubfeatureAction('approval.matrix', async () => {
        const sample = rfqs?.[0] || {};
        const res = await api.workflow.approvalMatrix({
            amount: Number(sample.amount || 56000),
            riskLevel: 'medium',
        });
        return res?.data || res;
    });

    const runDelegateApproval = async () => handleSubfeatureAction('approval.delegate', async () => {
        const res = await api.workflow.delegateApproval({
            from: user?.name || 'approver.l2',
            to: 'backup.approver',
            level: 'L2',
            reason: 'handover_for_leave',
            expiresAt: new Date(Date.now() + 2 * 86400000).toISOString(),
        });
        return res?.data || res;
    });

    const runApprovalAuditTrail = async () => handleSubfeatureAction('approval.auditTrail', async () => {
        const quoteId = rfqs?.[0]?.id || 'DEMO-RFQ';
        const created = await api.workflow.createAuditTrail({
            quoteId,
            action: 'approval_subfeature_triggered',
            actor: user?.name || 'system',
            note: 'Sub-layer action generated audit trace',
        });
        const rows = await api.workflow.getAuditTrail({ quoteId, limit: 5 });
        return { created: created?.data || created, recent: rows?.data || rows };
    });

    const runTargetPriceSuggestion = async () => handleSubfeatureAction('pricing.targetPrice', async () => {
        const suggestedPrice = PricingService.suggestTargetPrice(160, 25);
        return { cost: 160, targetMarginPct: 25, suggestedPrice };
    });

    const runNreCalculator = async () => handleSubfeatureAction('pricing.nreCalculate', async () => {
        const res = await api.pricing.nreCalculate({
            toolingCost: 8000,
            setupCost: 1200,
            engineeringCost: 3400,
        });
        return res?.data || res;
    });

    const runMoqTierRules = async () => handleSubfeatureAction('pricing.moqTier', async () => {
        const res = await api.pricing.moqTier({
            quantity: 2200,
            unitPrice: 1.25,
        });
        return res?.data || res;
    });

    const runRiskCoefficient = async () => handleSubfeatureAction('pricing.riskCoefficient', async () => {
        const res = await api.pricing.riskCoefficient({
            leadtimeWeeks: 9,
            volatility: 3,
        });
        return res?.data || res;
    });

    const runNextBestAction = async () => handleSubfeatureAction('followup.nextBestAction', async () => {
        const res = await api.customerInteractions.nextBestAction({
            isOpened: false,
            hasCounterOffer: false,
            isOverdue: true,
        });
        return res?.data || res;
    });

    const runFollowupSchedule = async () => handleSubfeatureAction('followup.schedule', async () => {
        const res = await api.customerInteractions.followupSchedule({
            baseDate: new Date().toISOString(),
            offsetsDays: [3, 7, 14],
        });
        return { count: (res?.data || res || []).length, rows: res?.data || res };
    });

    const runCounterOffer = async () => handleSubfeatureAction('interaction.counterOffer', async () => InteractionInsightsService.createCounterOffer({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        version: rfqs?.[0]?.version || 'V1',
        amount: 1200,
        currency: 'USD',
        note: 'Customer requested revised commercial terms',
    }));

    const runTrackOpenClick = async () => handleSubfeatureAction('interaction.trackOpenClick', async () => InteractionInsightsService.trackOpenClick({
        quoteId: rfqs?.[0]?.id || 'DEMO-RFQ',
        opened: true,
        clicked: true,
    }));

    const runMutationGuardCheck = async () => handleSubfeatureAction('risk.mutationGuard', async () => {
        const res = await api.compliance.mutationGuard({
            rfq: { status: rfqs?.[0]?.status || 'approved', id: rfqs?.[0]?.id || 'DEMO-RFQ' },
            actor: user || {},
            mutation: { reason: 'post-approval correction required' },
        });
        return res?.data || res;
    });

    const runInternalControlReport = async () => handleSubfeatureAction('risk.controlReport', async () => {
        const res = await api.compliance.internalControlReport();
        return res?.data || res;
    });

    const runTriggerBackup = async () => handleSubfeatureAction('ops.triggerBackup', async () => {
        const res = await api.backup.trigger();
        return res?.data || res;
    });

    const runOpsRetryProbe = async () => handleSubfeatureAction('ops.retryProbe', async () => {
        let attempts = 0;
        const result = await OpsReliabilityService.withRetry(async () => {
            attempts += 1;
            if (attempts < 2) throw new Error('transient');
            return { recovered: true };
        }, { retries: 2, retryDelayMs: 10 });
        return { attempts, ...result };
    });

    const runAiQuoteDraft = async () => handleSubfeatureAction('ai.quoteDraft', async () => AIProductivityService.quoteDraftGenerator({
        customer: rfqs?.[0]?.createdBy || 'Demo Customer',
        partNo: rfqs?.[0]?.bomPartNo || 'PART-001',
        quantity: 1200,
        dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    }));

    const runAiAnomalyDetect = async () => handleSubfeatureAction('ai.anomalyDetect', async () => AIProductivityService.anomalyDetector({
        marginPct: 8,
        amount: 140000,
    }));

    const runAiAutoSummary = async () => handleSubfeatureAction('ai.autoSummary', async () => ({
        summary: AIProductivityService.autoSummary(rfqs?.[0] || { id: 'DEMO-RFQ', bomPartNo: 'ASSY-DEMO', status: 'draft', total: 0 }),
    }));

    const runMobileQuickApproval = async () => handleSubfeatureAction('ai.quickApproval', async () => AIProductivityService.mobileQuickApproval(user || {}));

    const SUBFEATURE_ACTION_HANDLERS = {
        'intake.validation': runIntakeValidation,
        'intake.duplicate': runDuplicateDetection,
        'intake.emailParse': runEmailParse,
        'intake.attachmentVault': runAttachmentVault,
        'intake.batchImport': runBatchImportSimulate,
        'pricing.simulate': runPricingSimulation,
        'pricing.targetPrice': runTargetPriceSuggestion,
        'pricing.nreCalculate': runNreCalculator,
        'pricing.moqTier': runMoqTierRules,
        'pricing.riskCoefficient': runRiskCoefficient,
        'approval.transition': runApprovalTransitionCheck,
        'approval.escalation': runEscalationCheck,
        'approval.matrix': runApprovalMatrix,
        'approval.delegate': runDelegateApproval,
        'approval.auditTrail': runApprovalAuditTrail,
        'quote.versionDiff': runQuoteDiffCheck,
        'quote.preview': runQuotePreview,
        'quote.validityCheck': runQuoteValidityCheck,
        'quote.approvalLock': runQuoteApprovalLock,
        'quote.watermark': runQuoteWatermark,
        'quote.retentionPolicy': runQuoteRetentionPolicy,
        'quote.customerViewRules': runCustomerViewRules,
        'integration.drySync': runIntegrationDrySync,
        'integration.crmSync': runCrmSync,
        'integration.erpSync': runErpSync,
        'integration.quoteToSo': runQuoteToSo,
        'integration.biExport': runBiExport,
        'interaction.event': runInteractionEvent,
        'followup.nextBestAction': runNextBestAction,
        'followup.schedule': runFollowupSchedule,
        'interaction.counterOffer': runCounterOffer,
        'interaction.trackOpenClick': runTrackOpenClick,
        'ai.quoteDraft': runAiQuoteDraft,
        'ai.anomalyDetect': runAiAnomalyDetect,
        'ai.autoSummary': runAiAutoSummary,
        'ai.quickApproval': runMobileQuickApproval,
        'compliance.check': runComplianceCheck,
        'risk.mutationGuard': runMutationGuardCheck,
        'risk.controlReport': runInternalControlReport,
        'ops.snapshot': runOpsSnapshot,
        'ops.e2eTimeline': runOpsTimeline,
        'ops.retryCompensation': runRetryCompensationCheck,
        'ops.uatSandbox': runUatSandboxStatus,
        'ops.triggerBackup': runTriggerBackup,
        'ops.retryProbe': runOpsRetryProbe,
    };

    const modalOverlay = { position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999999 };
    const statusChangeOptions = getStatusChangeOptions();

    // ─── Render ───────────────────────────────────────
    return (
        <div className="animate-fade-in" style={{ paddingBottom: '2rem' }}>
            {/* BOM Table Panel (Create/Edit) */}
            {(creatingNew || editingRfq) && (
                <div style={{ position: 'fixed', inset: 0, height: '100dvh', background: 'var(--primary)', zIndex: 10000, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ padding: '0.75rem 2rem', borderBottom: '1px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--glass-bg)', position: 'sticky', top: 0, zIndex: 10 }}>
                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', margin: 0, fontSize: '1.2rem', fontWeight: '700' }}>
                            {creatingNew ? <Plus color="var(--accent)" size={20} /> : <Edit3 color="var(--accent)" size={20} />}
                            {creatingNew ? t('quotation.newWorkspace', {}, language) : t('quotation.editWorkspace', { id: editingRfq.id }, language)}
                        </h2>
                        <button onClick={() => { setCreatingNew(false); setEditingRfq(null); }} style={{ background: 'var(--secondary)', border: '1px solid var(--glass-border)', padding: '0.5rem', borderRadius: '50%', color: 'var(--text-secondary)', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <X size={20} />
                        </button>
                    </div>
                    <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: '1.5rem 2rem', display: 'flex' }}>
                        <BOMTable
                            initialData={editingRfq}
                            onSave={async () => { await refreshList(); setCreatingNew(false); setEditingRfq(null); }}
                            onCancel={() => { setCreatingNew(false); setEditingRfq(null); }}
                        />
                    </div>
                </div>
            )}

            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                    <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem' }}>{t('quotation.title', {}, language)}</h1>
                    <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{t('quotation.subtitle', {}, language)}</p>
                </div>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    {user?.permissions?.canViewPrices && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.8rem', background: 'var(--purple-bg)', color: 'var(--purple)', borderRadius: '10px', fontSize: '0.8rem', fontWeight: '700', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                            <ArrowRightLeft size={14} />
                            1 USD = {currentRate.rate} JPY
                        </div>
                    )}
                    {canEdit && (
                        <button onClick={() => setCreatingNew(true)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.25rem', fontSize: '0.9rem', boxShadow: '0 4px 12px var(--accent-glow)' }}>
                            <Plus size={18} /> {t('quotation.newQuotation', {}, language)}
                        </button>
                    )}
                    {canEdit && (
                        <button onClick={handleGenerateDummyQuotations} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.6rem 1.25rem', fontSize: '0.9rem' }}>
                            <RefreshCw size={16} /> {t('quotation.generateDummy', {}, language)}
                        </button>
                    )}
                </div>
            </header>

            {/* Quotation Indicators */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'var(--accent-subtle)', color: 'var(--accent)', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <FileText size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{rfqs.length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('quotation.totalRfqs', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <TrendingUp size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{rfqs.filter(r => normalizeStatus(r.status) === 'approved').length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('quotation.approved', {}, language)}</p>
                    </div>
                </div>
                <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', padding: '0.6rem', borderRadius: '10px', display: 'flex' }}>
                        <Clock size={20} />
                    </div>
                    <div>
                        <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{rfqs.filter(r => isPendingStatus(r.status)).length}</p>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '0.15rem' }}>{t('quotation.pendingReview', {}, language)}</p>
                    </div>
                </div>
            </div>

            {renderStatusTabs()}
            {renderSubfeatureTabs()}
            {renderSubfeaturePanel()}

            {statusActionMessage && (
                <div
                    className="glass-card"
                    style={{
                        padding: '0.85rem 1rem',
                        marginBottom: '1rem',
                        border: statusActionType === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(22,163,74,0.25)',
                        background: statusActionType === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(22,163,74,0.08)',
                        color: statusActionType === 'error' ? '#dc2626' : '#16a34a',
                        fontSize: '0.9rem',
                        fontWeight: '600'
                    }}
                >
                    {statusActionMessage}
                </div>
            )}

            {/* Controls Bar */}
            <div className="glass-card" style={{ padding: '0.75rem 1rem', marginBottom: '1rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <button onClick={toggleSelectAll} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: selectedIds.size === filteredRfqs.length && filteredRfqs.length > 0 ? 'var(--accent)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center' }}>
                        {selectedIds.size === filteredRfqs.length && filteredRfqs.length > 0 ? <CheckSquare size={18} /> : <Square size={18} />}
                    </button>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: '500', minWidth: '80px' }}>
                        {selectedIds.size > 0 ? t('quotation.selectedCount', { count: selectedIds.size }, language) : t('quotation.selectAll', {}, language)}
                    </span>

                    {/* Bulk Actions Menu */}
                    {selectedIds.size > 0 && (
                        <div style={{ display: 'flex', gap: '0.5rem', paddingLeft: '1rem', borderLeft: '1px solid var(--glass-border)' }}>
                            {canChangeStatus && statusChangeOptions.length > 0 && (
                                <select
                                    onChange={(e) => { if (e.target.value) handleBatchStatus(e.target.value); e.target.value = ''; }}
                                    style={{ padding: '0.35rem 0.5rem', fontSize: '0.8rem', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'white' }}
                                    defaultValue=""
                                >
                                    <option value="" disabled>{t('quotation.changeStatus', {}, language)}</option>
                                    {statusChangeOptions.map((opt) => (
                                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                </select>
                            )}
                            {canDelete && (
                                <button onClick={handleBatchDelete} className="btn-secondary" style={{ color: '#ef4444', padding: '0.35rem 0.6rem', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Trash2 size={14} /> {t('common.delete', {}, language)}
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginLeft: 'auto' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--secondary)', padding: '0.4rem 0.8rem', borderRadius: 'var(--radius)', border: '1px solid var(--glass-border)' }}>
                        <Search size={16} color="var(--text-secondary)" />
                        <input
                            placeholder={t('quotation.searchPlaceholder', {}, language)}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            style={{ background: 'transparent', border: 'none', fontSize: '0.85rem', outline: 'none', width: '180px' }}
                        />
                    </div>
                    <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value)}
                        style={{ padding: '0.4rem 0.8rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)', fontSize: '0.85rem', cursor: 'pointer' }}
                    >
                        <option value="date-desc">{t('common.sortNewestFirst', {}, language)}</option>
                        <option value="date-asc">{t('common.sortOldestFirst', {}, language)}</option>
                        {user?.permissions?.canViewPrices && (
                            <>
                                <option value="price-desc">{t('common.sortHighestPrice', {}, language)}</option>
                                <option value="price-asc">{t('common.sortLowestPrice', {}, language)}</option>
                            </>
                        )}
                    </select>
                    <button onClick={handleExportSummary} className="btn-secondary" style={{ padding: '0.4rem 0.8rem', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.85rem' }}>
                        <Download size={16} /> {t('quotation.exportList', {}, language)}
                    </button>
                    {compareList.length >= 2 && (
                        <button onClick={() => setShowCompareModal(true)} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
                            <ArrowRightLeft size={16} /> {t('common.compare', {}, language)}
                        </button>
                    )}
                </div>
            </div>

            {/* List */}
            {loading && filteredRfqs.length === 0 ? (
                <div className="glass-card" style={{ padding: '5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <RefreshCw className="animate-spin" size={48} style={{ marginBottom: '1rem', opacity: 0.3 }} color="var(--accent)" />
                    <p style={{ fontSize: '1.1rem' }}>{t('quotation.loading', {}, language)}</p>
                </div>
            ) : !loading && filteredRfqs.length === 0 ? (
                <div className="glass-card" style={{ padding: '5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <FileText size={48} style={{ marginBottom: '1rem', opacity: 0.3 }} />
                    <p style={{ fontSize: '1.1rem' }}>{t('quotation.noQuotations', {}, language)}</p>
                </div>
            ) : (
                <div className="glass-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '1000px' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid var(--glass-border)', background: 'var(--glass-bg)', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                                    <th style={{ padding: '1rem', width: '50px', textAlign: 'center' }}></th>
                                    <th style={{ padding: '1rem' }}>{t('quotation.rfqId', {}, language)}</th>
                                    <th style={{ padding: '1rem' }}>{t('quotation.bomPartNo', {}, language)}</th>
                                    <th style={{ padding: '1rem' }}>{t('common.version', {}, language)}</th>
                                    <th style={{ padding: '1rem' }}>{t('quotation.status', {}, language)}</th>
                                    <th style={{ padding: '1rem' }}>{t('quotation.dateCreator', {}, language)}</th>
                                    {user?.permissions?.canViewPrices && <th style={{ padding: '1rem', textAlign: 'right' }}>{t('common.total', {}, language)}</th>}
                                    <th style={{ padding: '1rem', textAlign: 'center', width: '260px' }}>{t('common.actions', {}, language)}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRfqs.map(rfq => {
                                    const idVerStr = `${rfq.id}::${rfq.version}`;
                                    const isSelected = selectedIds.has(idVerStr);
                                    const isCompared = compareList.find(r => r.id === rfq.id && r.version === rfq.version);
                                    const normalizedStatus = normalizeStatus(rfq.status);
                                    const statusStyle = getStatusStyle(normalizedStatus);

                                    return (
                                        <tr key={idVerStr} style={{
                                            borderBottom: '1px solid var(--glass-border)',
                                            background: isSelected ? 'var(--accent-subtle)' : isCompared ? 'rgba(139,92,246,0.05)' : 'white',
                                            transition: 'background 0.2s'
                                        }}>
                                            <td style={{ padding: '1rem', textAlign: 'center' }}>
                                                <button onClick={() => toggleSelect(idVerStr)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: isSelected ? 'var(--accent)' : 'var(--text-secondary)' }}>
                                                    {isSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                                                </button>
                                            </td>
                                            <td style={{ padding: '1rem', fontWeight: '600' }}>
                                                <div
                                                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: canEdit ? 'pointer' : 'default', color: canEdit ? 'var(--accent)' : 'inherit' }}
                                                    onClick={() => canEdit && setEditingRfq(rfq)}
                                                    onMouseEnter={(e) => { if (canEdit) e.currentTarget.style.textDecoration = 'underline'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.textDecoration = 'none'; }}
                                                    title={canEdit ? t('quotation.editQuotation', {}, language) : ""}
                                                >
                                                    <FileText size={16} color="var(--accent)" /> {rfq.id}
                                                </div>
                                            </td>
                                            <td style={{ padding: '1rem', color: 'var(--text-primary)', fontWeight: '500' }}>{rfq.bomPartNo || '—'}</td>
                                            <td style={{ padding: '1rem' }}>
                                                <span style={{ fontSize: '0.75rem', fontWeight: '700', padding: '0.2rem 0.5rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: '4px' }}>
                                                    {rfq.version}
                                                </span>
                                            </td>
                                            <td style={{ padding: '1rem' }}>
                                                <span style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                                    background: statusStyle.bg, color: statusStyle.color,
                                                    padding: '0.25rem 0.6rem', borderRadius: '100px', fontSize: '0.8rem', fontWeight: '600', textTransform: 'capitalize'
                                                }}>
                                                    {statusStyle.icon} {statusLabel(normalizedStatus)}
                                                </span>
                                            </td>
                                            <td style={{ padding: '1rem' }}>
                                                <div style={{ fontSize: '0.85rem' }}>{rfq.timestamp}</div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{rfq.createdBy || t('common.unknown', {}, language)}</div>
                                                {rfq.exchangeRateSnapshot?.rate && (
                                                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                                        FX 1 USD = ¥{Number(rfq.exchangeRateSnapshot.rate).toFixed(2)}
                                                    </div>
                                                )}
                                            </td>
                                            {user?.permissions?.canViewPrices && (
                                                <td style={{ padding: '1rem', textAlign: 'right', fontWeight: '700', fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                                                    {CurrencyService.formatPrice(rfq.total, rfq.displayCurrency || 'USD')}
                                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                                                        {t('quotation.itemsCount', { count: rfq.items.length }, language)}
                                                    </div>
                                                </td>
                                            )}
                                            {!user?.permissions?.canViewPrices && (
                                                <td style={{ padding: '1rem', textAlign: 'right', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                                                    {t('quotation.itemsCount', { count: rfq.items.length }, language)}
                                                </td>
                                            )}
                                            <td style={{ padding: '1rem', textAlign: 'center' }}>
                                                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                                    {(() => {
                                                        const rowActions = getRowStatusActions(rfq);
                                                        if (rowActions.length === 0) return null;
                                                        return (
                                                            <select
                                                                onChange={(e) => {
                                                                    if (!e.target.value) return;
                                                                    handleRowStatusChange(rfq, e.target.value);
                                                                    e.target.value = '';
                                                                }}
                                                                defaultValue=""
                                                                style={{ padding: '0.32rem 0.45rem', fontSize: '0.72rem', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'white', maxWidth: '150px' }}
                                                                title={t('quotation.submitReview', {}, language)}
                                                            >
                                                                <option value="" disabled>{t('quotation.submitReviewPlaceholder', {}, language)}</option>
                                                                {rowActions.map((a) => (
                                                                    <option key={a.value} value={a.value}>{a.label}</option>
                                                                ))}
                                                            </select>
                                                        );
                                                    })()}
                                                    <button onClick={() => toggleCompare(rfq)} title={t('quotation.selectForCompare', {}, language)} style={{ padding: '0.4rem', borderRadius: '4px', cursor: 'pointer', background: isCompared ? 'var(--purple-bg)' : 'var(--secondary)', color: isCompared ? 'var(--purple)' : 'var(--text-muted)', border: 'none' }}>
                                                        <ArrowRightLeft size={16} />
                                                    </button>
                                                    {canEdit && (
                                                        <button onClick={() => setEditingRfq(rfq)} title={t('quotation.editQuotation', {}, language)} style={{ padding: '0.4rem', borderRadius: '4px', cursor: 'pointer', background: 'var(--accent-subtle)', color: 'var(--accent)', border: 'none' }}>
                                                            <Edit3 size={16} />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Delete Confirmation Modal */}
            {showCompareModal && compareList.length >= 2 && (
                <RFQCompareModal
                    rfqs={compareList}
                    baselineKey={baselineCompareKey}
                    displayCurrency={compareCurrency}
                    currentRate={compareRate}
                    onClose={() => setShowCompareModal(false)}
                />
            )}

            {showDeleteConfirm && (
                <div style={modalOverlay} onClick={() => setShowDeleteConfirm(false)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '440px', width: '90%', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <div style={{ color: '#ef4444', marginBottom: '1rem' }}>
                            <AlertCircle size={48} style={{ margin: '0 auto' }} />
                        </div>
                        <h3 style={{ marginBottom: '1rem', fontSize: '1.25rem' }}>{t('quotation.confirmDeletion', {}, language)}</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', lineHeight: '1.5' }}>
                            {t('quotation.deleteSelectedConfirm', { count: selectedIds.size }, language)}<br />
                            {t('common.cannotBeUndone', {}, language)}
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button onClick={() => setShowDeleteConfirm(false)} className="btn-secondary" style={{ flex: 1 }}>
                                {t('common.cancel', {}, language)}
                            </button>
                            <button onClick={executeBatchDelete} className="btn-primary" style={{ flex: 1, background: '#ef4444', border: 'none', boxShadow: '0 4px 12px rgba(239, 68, 68, 0.2)' }}>
                                {t('common.deleteAll', {}, language)}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function ComparisonSummary({ info, label, canViewPrices, language }) {
    return (
        <div style={{ padding: '1.5rem', background: 'var(--secondary)', borderRadius: 'var(--radius)', border: '1px solid var(--glass-border)' }}>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', marginBottom: '0.75rem', letterSpacing: '0.05em' }}>{label}</p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                    <h3 style={{ fontSize: '1.3rem', fontWeight: '700', marginBottom: '0.2rem' }}>{info.id}</h3>
                    <p style={{ color: 'var(--text-primary)', fontWeight: '600', fontSize: '0.95rem', marginBottom: '0.2rem' }}>{info.bomPartNo || t('quotation.noTopPn', {}, language)}</p>
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: '700', padding: '0.1rem 0.4rem', background: 'white', border: '1px solid var(--glass-border)', borderRadius: '4px', color: 'var(--text-primary)' }}>{info.version}</span>
                        {info.timestamp}
                    </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                    {canViewPrices && <p style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--accent)', lineHeight: 1 }}>{CurrencyService.formatPrice(info.total, info.displayCurrency || 'USD')}</p>}
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>{t('quotation.itemsCount', { count: info.items.length }, language)}</p>
                </div>
            </div>
        </div>
    );
}
