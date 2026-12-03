import { useState, useEffect, useRef } from 'react';
import { Search, Plus, Trash2, Layers, Save, Copy, CornerDownRight, Package, Download, Upload, FileText, X, GitBranch, RefreshCw, ArrowDownToLine, Clipboard, AlertCircle, ArrowRightLeft } from 'lucide-react';
import { analyzeHeaders, applySuggestions, needsReview } from '../services/ColumnMapper';
import ColumnMappingPreview from '../components/ColumnMappingPreview';
import BOMCompareModal from '../components/BOMCompareModal';
import * as XLSX from 'xlsx';
import { BOMService } from '../services/BOMService';
import { MaterialService } from '../services/MaterialService';
import { CurrencyService } from '../services/CurrencyService';
import { AuditService } from '../services/AuditService';
import { RoleService } from '../services/RoleService';
import { ImportValidationService } from '../services/ImportValidationService';
import { resolveBaselineAndDefaultTarget, sortBomsForTimeline } from '../utils/BOMCostCompare';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { parseSpreadsheetRows } from '../utils/spreadsheetHeaders';

// ─── Tree helpers ─────────────────────────────────────
function getTreePrefix(item, items) {
    const level = item.level || 1;
    if (level <= 1) return '';
    let prefix = '';
    for (let l = 2; l <= level; l++) {
        if (l < level) prefix += '│  ';
        else prefix += isLastSibling(item, items) ? '└ ' : '├ ';
    }
    return prefix;
}

function isLastSibling(item, items) {
    const idx = items.indexOf(item);
    const level = item.level || 1;
    for (let i = idx + 1; i < items.length; i++) {
        const nl = items[i].level || 1;
        if (nl < level) return true;
        if (nl === level) return false;
    }
    return true;
}

function getAltLabel(item) {
    return item.altGroup ? `ALT-${String(item.altGroup).slice(-4)}` : null;
}

// ─── Styles ───────────────────────────────────────────
const treeFont = { fontFamily: 'monospace', whiteSpace: 'pre', color: 'var(--text-muted)', userSelect: 'none' };
const altBadgeStyle = { display: 'inline-block', fontSize: '0.55rem', padding: '0.05rem 0.3rem', background: 'rgba(245,158,11,0.12)', color: '#d97706', borderRadius: '3px', fontWeight: '700', marginLeft: '0.2rem' };
const levelBadge = (lvl) => ({
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: '20px', height: '20px', borderRadius: '50%', fontSize: '0.65rem', fontWeight: '700',
    background: lvl === 1 ? 'var(--accent-subtle)' : lvl === 2 ? 'rgba(139,92,246,0.1)' : 'rgba(34,197,94,0.1)',
    color: lvl === 1 ? 'var(--accent)' : lvl === 2 ? '#8b5cf6' : '#22c55e'
});

export default function BOMManagement() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [bomList, setBomList] = useState([]);
    const [searchKw, setSearchKw] = useState('');
    const [selectedBom, setSelectedBom] = useState(null);
    const [editing, setEditing] = useState(false);
    const [notification, setNotification] = useState(null);
    const [showModuleModal, setShowModuleModal] = useState(false);
    const [moduleInsertIdx, setModuleInsertIdx] = useState(-1);
    const [moduleInsertLevel, setModuleInsertLevel] = useState(2);

    const [materialPrices, setMaterialPrices] = useState({});
    const [displayCurrency, setDisplayCurrency] = useState('JPY');
    const [filterCategory, setFilterCategory] = useState('All');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [showBatchDeleteModal, setShowBatchDeleteModal] = useState(false);
    const [showClearAllModal, setShowClearAllModal] = useState(false);
    const [showCompareModal, setShowCompareModal] = useState(false);
    const [compareBoms, setCompareBoms] = useState({ list: [], baselineId: null, targetId: null });
    const [columnMappingState, setColumnMappingState] = useState(null);
    const [itemSearch, setItemSearch] = useState('');
    const [suggestions, setSuggestions] = useState({ id: null, list: [] });
    const [showPasteModal, setShowPasteModal] = useState(false);
    const [pasteContent, setPasteContent] = useState('');
    const [dupWarning, setDupWarning] = useState(null);
    const [selectedBomIds, setSelectedBomIds] = useState([]);
    const [batchUploadState, setBatchUploadState] = useState(null);

    const [editName, setEditName] = useState('');
    const [editTopPartNo, setEditTopPartNo] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editVersion, setEditVersion] = useState('V1');
    const [editStatus, setEditStatus] = useState('Prototype');
    const [editItems, setEditItems] = useState([]);
    const [editChangeLog, setEditChangeLog] = useState([]);

    const renderCountRef = useRef(0);
    const searchTimerRef = useRef(null);
    const fileInputRef = useRef(null);
    const batchUploadRef = useRef(null);

    const currentRate = CurrencyService.getCurrentRate()?.rate || 150;
    const perms = user?.permissions || {};
    const canEdit = perms.canManageBOM;
    const isAdmin = user?.role === 'admin';

    useEffect(() => {
        renderCountRef.current = 0;
    }, [bomList]);

    renderCountRef.current += 1;

    useEffect(() => {
        const timer = setTimeout(() => {
            renderCountRef.current = 0;
        }, 1000);
        return () => clearTimeout(timer);
    });

    console.log("[BOMManagement] Rendering iteration:", renderCountRef.current);

    useEffect(() => {
        const fetchPrices = async () => {
            try {
                const materials = await MaterialService.getAll() || [];
                const priceMap = {};
                materials.forEach(m => {
                    // Always convert the base material price to USD for the internal priceMap map (which stores values in USD)
                    const ccy = m.currency || 'USD';
                    const usdPrice = CurrencyService.convert(Number(m.currentPrice) || 0, ccy, 'USD', currentRate);
                    if (m.partNo) priceMap[String(m.partNo).toLowerCase().trim()] = usdPrice;
                    if (m.mpn) priceMap[String(m.mpn).toLowerCase().trim()] = usdPrice;
                    if (m.atjPartNo) priceMap[String(m.atjPartNo).toLowerCase().trim()] = usdPrice;
                });
                setMaterialPrices(priceMap);
            } catch (err) {
                console.error("Failed to fetch material prices", err);
            }
        };
        fetchPrices();
    }, []);

    const [allBoms, setAllBoms] = useState([]);
    const [searchInput, setSearchInput] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);

    const refreshList = async () => {
        setLoading(true);
        try {
            const list = await BOMService.getAll();
            setAllBoms(list);
            const kw = searchKw.trim().toLowerCase();
            setBomList(kw ? list.filter(b =>
                (b.id || '').toLowerCase().includes(kw) ||
                (b.name || '').toLowerCase().includes(kw) ||
                (b.topPartNo || '').toLowerCase().includes(kw) ||
                (b.description || '').toLowerCase().includes(kw)
            ) : list);
        } catch (err) {
            console.error('Failed to fetch BOM list', err);
            const reason = String(err?.message || '').trim();
            setError(reason ? `${t('bom.failedToLoadBoms', {}, language)}: ${reason}` : t('bom.failedToLoadBoms', {}, language));
        } finally {
            setLoading(false);
        }
    };

    // Debounce: only fetch from server on mount; filter locally on search
    useEffect(() => {
        refreshList();
    }, []);

    // Local filter — instant, no API call
    useEffect(() => {
        const kw = searchKw.trim().toLowerCase();
        setBomList(kw ? allBoms.filter(b =>
            (b.id || '').toLowerCase().includes(kw) ||
            (b.name || '').toLowerCase().includes(kw) ||
            (b.topPartNo || '').toLowerCase().includes(kw) ||
            (b.description || '').toLowerCase().includes(kw)
        ) : allBoms);
    }, [searchKw, allBoms]);

    const searchSuggestions = searchInput.length >= 1
        ? allBoms
            .filter(b =>
                (b.topPartNo || '').toLowerCase().includes(searchInput.toLowerCase()) ||
                (b.id || '').toLowerCase().includes(searchInput.toLowerCase())
            )
            .slice(0, 6)
        : [];

    const handleReEvaluatePrices = async () => {
        console.log("[BOMManagement] handleReEvaluatePrices started");
        setShowConfirmModal(false);

        try {
            setLoading(true);
            const boms = await BOMService.getAll();
            const materials = await MaterialService.getAll();
            const matMap = {};
            materials.forEach(m => {
                if (m.mpn) matMap[m.mpn.toLowerCase()] = m;
                if (m.atjPartNo) matMap[m.atjPartNo.toLowerCase()] = m;
                if (m.partNo) matMap[m.partNo.toLowerCase()] = m;
            });

            let updatedCount = 0;
            for (const bom of boms) {
                let changed = false;
                const updatedItems = (bom.items || []).map(item => {
                    const key1 = (item.mpn || '').toLowerCase();
                    const key2 = (item.partNo || '').toLowerCase();
                    const matched = matMap[key1] || matMap[key2];

                    if (matched && matched.currentPrice !== item.unitPrice) {
                        changed = true;
                        return {
                            ...item,
                            unitPrice: matched.currentPrice,
                            currency: matched.currency || item.currency,
                            total: item.qty * matched.currentPrice
                        };
                    }
                    return item;
                });

                if (changed) {
                    bom.items = updatedItems;
                    bom.changeLog = bom.changeLog || [];
                    bom.changeLog.push(`Re-evaluated prices on ${new Date().toLocaleString()}`);
                    await BOMService.save(bom);
                    updatedCount++;
                }
            }

            AuditService.logAction(user?.name, 'UPDATE_PRICE', 'BOMs', `Re-evaluated prices for ${updatedCount} BOM(s)`);
            setNotification(t('bom.updatedPricesSuccess', { count: updatedCount }, language));
            setTimeout(() => setNotification(null), 3000);
            refreshList();
        } catch (err) {
            console.error('Error re-evaluating prices:', err);
            setError(t('bom.failedReevaluatePrices', {}, language));
            setTimeout(() => setError(null), 5000);
        } finally {
            setLoading(false);
        }
    };

    const openCompare = async () => {
        if (selectedBomIds.length < 2) return;
        setLoading(true);
        try {
            const loaded = await Promise.all(selectedBomIds.map((id) => BOMService.getById(id)));
            const valid = loaded.filter(Boolean);
            if (valid.length < 2) {
                setError(t('bom.failedLoadComparison', {}, language));
                return;
            }
            const sorted = sortBomsForTimeline(valid);
            const { baselineId, defaultTargetId } = resolveBaselineAndDefaultTarget(sorted);
            setCompareBoms({ list: sorted, baselineId, targetId: defaultTargetId });
            setShowCompareModal(true);
        } catch (err) {
            setError(t('bom.failedLoadComparison', {}, language));
        } finally {
            setLoading(false);
        }
    };

    const notify = (msg) => { setNotification(msg); setTimeout(() => setNotification(null), 3000); };
    const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

    const describeBomWriteError = (err) => {
        const sourceMode = BOMService.getSourceMode?.() || { mode: 'unknown', usingApi: false };
        const message = String(err?.message || err || '').trim();

        if (message.includes('ENOTFOUND') || message.includes('fetch failed')) {
            return sourceMode.usingApi
                ? 'BOM save failed: internal BOM API is unreachable.'
                : 'BOM save failed: current BOM source is unreachable.';
        }

        if (message.includes('VITE_BOM_API_BASE_URL is not configured')) {
            return 'BOM save failed: internal BOM API base URL is not configured.';
        }

        return `BOM save failed: ${message || 'unknown error'}`;
    };

    const validateImportedRows = (rows, sourceLabel = 'Import') => {
        const validation = ImportValidationService.dryRun(rows);
        if (validation.isValid) return true;

        const rowDetails = validation.errors
            .slice(0, 5)
            .map(err => `Row ${err.rowNumber}: ${err.errors.join(', ')}`)
            .join(' | ');
        const suffix = validation.errorCount > 5 ? ' | ...' : '';
        const message = `${sourceLabel} blocked: ${validation.errorCount} invalid row(s). ${rowDetails}${suffix}`;

        setError(message);
        setTimeout(() => setError(null), 7000);
        notify(`${sourceLabel} blocked. Fix Part No and Qty > 0, then try again.`);
        return false;
    };

    // ─── BOM List Actions ─────────────────────────────
    const createNewBom = async () => {
        const nextIdStr = await BOMService.nextId();
        const newBom = {
            id: nextIdStr, name: '', topPartNo: '', description: '',
            version: 'V1', status: 'Prototype', changeLog: [],
            items: [{ id: Date.now(), level: 1, altGroup: null, partNo: '', description: '', qty: 1, unit: 'pcs', remark: '' }]
        };
        openBom(newBom);
    };

    const openBom = (bom) => {
        setSelectedBom(bom);
        setEditName(bom.name || '');
        setEditTopPartNo(bom.topPartNo || '');
        setEditDescription(bom.description || '');
        setEditVersion(bom.version || 'V1');
        setEditStatus(bom.status || 'Prototype');
        setEditItems(bom.items || []);
        setEditChangeLog(bom.changeLog || []);
        setEditing(true);
    };

    const deleteBom = async (id) => {
        if (!window.confirm(t('bom.confirmDelete', {}, language))) return;
        await BOMService.delete(id);
        await refreshList();
        if (selectedBom?.id === id) { setSelectedBom(null); setEditing(false); }
        notify(t('bom.deleteSuccess', {}, language));
    };

    const toggleSelectBom = (id) => {
        setSelectedBomIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
    };

    const toggleSelectAll = () => {
        if (selectedBomIds.length === bomList.length) setSelectedBomIds([]);
        else setSelectedBomIds(bomList.map(b => b.id));
    };

    const handleClearAllBoms = async () => {
        if (!isAdmin) return;
        try {
            setLoading(true);
            setShowClearAllModal(false);
            const all = await BOMService.getAll();
            const ids = all.map(b => b.id);
            if (ids.length > 0) await BOMService.batchDelete(ids);
            AuditService.logAction(user?.name, 'CLEAR_ALL_BOM', 'BOMs', `Cleared all ${ids.length} BOMs`);
            setAllBoms([]);
            setBomList([]);
            setSelectedBom(null);
            setSelectedBomIds([]);
            notify(t('bom.clearSuccess', { count: ids.length }, language));
        } catch (err) {
            console.error('Clear all failed:', err);
            notify(t('bom.clearFailed', { message: err.message }, language));
        } finally {
            setLoading(false);
        }
    };

    const handleBatchDelete = async () => {
        if (!isAdmin) return;
        if (selectedBomIds.length === 0) return;
        try {
            setLoading(true);
            await BOMService.batchDelete(selectedBomIds);
            AuditService.logAction(user?.name, 'BATCH_DELETE_BOM', 'BOMs', `Deleted ${selectedBomIds.length} BOMs: ${selectedBomIds.join(', ')}`);
            notify(t('bom.batchDeleteSuccess', { count: selectedBomIds.length }, language));
            setSelectedBomIds([]);
            setShowBatchDeleteModal(false);
            await refreshList();
        } catch (err) {
            console.error('Batch delete failed:', err);
            notify(t('bom.batchDeleteFailed', {}, language));
        } finally {
            setLoading(false);
        }
    };

    const saveBom = async () => {
        // Duplicate PN validation: same partNo cannot appear twice under the same parent
        const dupCheck = findDuplicateParts(editItems);
        if (dupCheck.length > 0) {
            const dupStr = dupCheck.map(d => `"${d.partNo}" (parent: ${d.parent})`).join(', ');
            notify(t('bom.duplicatePartWarning', { parts: dupStr }, language));
            setDupWarning(dupCheck.map(d => d.partNo));
            return;
        }
        setDupWarning(null);

        // Add change log entry
        const newLog = [...editChangeLog, {
            version: editVersion,
            date: new Date().toISOString(),
            user: user?.name || 'Unknown',
            action: selectedBom?.createdAt ? 'UPDATE' : 'CREATE',
            summary: `${editItems.length} items`
        }];

        const bom = {
            ...selectedBom, name: editName, topPartNo: editTopPartNo,
            description: editDescription, version: editVersion,
            status: editStatus,
            items: editItems, changeLog: newLog,
            savedBy: user?.name || 'Unknown'
        };
        await BOMService.save(bom);
        AuditService.logAction(user?.name || 'Unknown', 'SAVE_BOM', bom.id, `${editVersion} ${editItems.length} items`);
        setSelectedBom(bom);
        setEditChangeLog(newLog);
        await refreshList();
        notify(t('bom.savedSuccess', { id: bom.id, version: editVersion }, language));
    };

    const bumpVersion = () => {
        const match = editVersion.match(/V(\d+)/i);
        if (match) setEditVersion(`V${parseInt(match[1]) + 1}`);
        else setEditVersion(editVersion + '.1');
    };

    const closeBom = () => { setSelectedBom(null); setEditing(false); };

    // ─── Item Actions ─────────────────────────────────
    const addItem = () => {
        setEditItems([...editItems, {
            id: Date.now(), level: 1, altGroup: null,
            partNo: '', mpn: '', description: '', qty: 1, unit: 'pcs', remark: ''
        }]);
    };

    const addChild = (parentId) => {
        const idx = editItems.findIndex(i => i.id === parentId);
        if (idx === -1) return;
        const parent = editItems[idx];
        const childLevel = (parent.level || 1) + 1;
        let insertIdx = idx + 1;
        while (insertIdx < editItems.length && (editItems[insertIdx].level || 1) > (parent.level || 1)) insertIdx++;
        const newItems = [...editItems];
        newItems.splice(insertIdx, 0, {
            id: Date.now(), level: childLevel, altGroup: null,
            partNo: '', mpn: '', description: '', qty: 1, unit: 'pcs', remark: ''
        });
        setEditItems(newItems);
    };

    const addAlternative = (itemId) => {
        const idx = editItems.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const source = editItems[idx];
        const altGroup = source.altGroup || Date.now();
        const newItems = [...editItems];
        if (!source.altGroup) newItems[idx] = { ...source, altGroup };
        newItems.splice(idx + 1, 0, {
            id: Date.now() + 1, level: source.level || 1, altGroup,
            partNo: '', mpn: '', description: '', qty: 0, unit: source.unit || 'pcs',
            remark: `Alt of ${source.partNo || '?'}`
        });
        setEditItems(newItems);
    };

    const removeItem = (id) => setEditItems(editItems.filter(i => i.id !== id));

    const updateItem = (id, field, value) => {
        setEditItems(prev => {
            const newItems = prev.map(item => item.id === id ? { ...item, [field]: value } : item);
            if (field === 'qty') {
                const target = newItems.find(i => i.id === id);
                if (target?.altGroup && (Number(value) || 0) > 0) {
                    newItems.filter(i => i.altGroup === target.altGroup && i.id !== id)
                        .forEach(sib => { const si = newItems.findIndex(i => i.id === sib.id); newItems[si] = { ...sib, qty: 0 }; });
                }
            }
            return newItems;
        });
    };

    const handleSaveList = async () => {
        await saveBom();
    };

    const handleSyncPrices = async () => {
        try {
            const materials = await MaterialService.getAll() || [];
            const matMap = {};
            materials.forEach(m => {
                if (m.partNo) matMap[String(m.partNo).toLowerCase().trim()] = m;
                if (m.atjPartNo) matMap[String(m.atjPartNo).toLowerCase().trim()] = m;
                if (m.mpn) matMap[String(m.mpn).toLowerCase().trim()] = m;
            });

            let updatedCount = 0;
            setEditItems(prev => prev.map(item => {
                const k1 = (item.partNo || '').toLowerCase().trim();
                const k2 = (item.atjPartNo || '').toLowerCase().trim();
                const k3 = (item.mpn || '').toLowerCase().trim();
                const mat = matMap[k1] || matMap[k2] || matMap[k3];

                if (mat && (Number(item.unitPrice) !== Number(mat.currentPrice) || item.currency !== mat.currency)) {
                    updatedCount++;
                    return { 
                        ...item, 
                        unitPrice: Number(mat.currentPrice) || 0, 
                        currency: mat.currency || 'USD' 
                    };
                }
                return item;
            }));
            notify(t('bom.syncSuccess', { count: updatedCount }, language));
        } catch (err) {
            console.error('Failed to sync prices:', err);
            notify(t('bom.syncFailed', {}, language));
        }
    };

    // ─── Module Import: Insert sub-BOM as module ──────
    const openModuleImport = (afterItemId) => {
        const idx = editItems.findIndex(i => i.id === afterItemId);
        const parent = editItems[idx];
        setModuleInsertIdx(idx);
        setModuleInsertLevel((parent?.level || 1) + 1);
        setShowModuleModal(true);
    };

    const importModule = (sourceBom) => {
        if (!sourceBom?.items?.length) return;
        const baseLevel = moduleInsertLevel;
        // Re-id and adjust levels
        const moduleItems = sourceBom.items.map((item, i) => ({
            ...item,
            id: Date.now() + i + 100,
            level: (item.level || 1) + baseLevel - 1,
            altGroup: item.altGroup ? item.altGroup + Date.now() : null, // unique alt groups
        }));
        const newItems = [...editItems];
        // Insert after parent's descendants
        let insertIdx = moduleInsertIdx + 1;
        while (insertIdx < newItems.length && (newItems[insertIdx].level || 1) > (editItems[moduleInsertIdx]?.level || 1)) insertIdx++;
        newItems.splice(insertIdx, 0, ...moduleItems);
        setEditItems(newItems);
        setShowModuleModal(false);
        notify(t('bom.moduleImported', { name: sourceBom.name || sourceBom.id, count: moduleItems.length }, language));
    };

    // ─── Autocomplete ─────────────────────────────────
    const handlePartNoChange = (id, value) => {
        updateItem(id, 'partNo', value);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        if (value.length >= 2) {
            searchTimerRef.current = setTimeout(async () => {
                const matches = await MaterialService.searchAutocomplete(value, 6);
                setSuggestions({ id, list: matches });
            }, 150);
        } else setSuggestions({ id: null, list: [] });
    };

    const selectSuggestion = (itemId, material) => {
        setEditItems(editItems.map(item => item.id === itemId ? {
            ...item,
            partNo: material.atjPartNo || material.partNo, // Use ATJ PN as main part number
            mpn: material.mpn || '',
            description: material.description || item.description,
            unitPrice: Number(material.currentPrice) || 0,
            currency: material.currency || 'USD',
        } : item));
        setSuggestions({ id: null, list: [] });
    };

    // ─── Export / Upload ──────────────────────────────
    const handleExport = async () => {
        if (editItems.length === 0) return;
        const rows = editItems.map(item => ({
            'Level': item.level || 1, 'Alt Group': item.altGroup || '',
            'ATJ PN': item.partNo || '', 'MPN': item.mpn || '', 'Description': item.description || '',
            'Qty': item.qty || 0, 'Unit Price': item.unitPrice || 0, 'Currency': item.currency || 'USD',
            'Unit': item.unit || 'pcs', 'Remark': item.remark || '',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'BOM');

        const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `${selectedBom?.id || 'BOM'}_${editTopPartNo}_${editVersion}.xlsx`;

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
            return; // Abort silently if user cancelled
        }
        notify(t('bom.exportedOne', {}, language));
    };

    const handleBatchExportExcel = async () => {
        if (!bomList || bomList.length === 0) {
            notify(t('bom.noBomsToExport', {}, language));
            return;
        }

        const wb = XLSX.utils.book_new();

        const allRows = [];

        bomList.forEach((bom) => {
            const items = bom.items || [];
            const parentMap = {};
            parentMap[0] = { partNo: bom.topPartNo, desc: bom.description || bom.name };

            let hasLinks = false;

            items.forEach(item => {
                const lvl = Number(item.level) || 1;
                parentMap[lvl] = { partNo: item.partNo, desc: item.description };

                let parent = parentMap[lvl - 1];
                if (!parent) parent = parentMap[0];

                if (item.partNo === parent.partNo) return;

                hasLinks = true;
                allRows.push({
                    '製品ATJ品番': bom.topPartNo || '',
                    '製品品目内容': bom.description || bom.name || '',
                    '親品目ATJ品番': parent.partNo || '',
                    '親品目内容': parent.desc || '',
                    '構成品ATJ品番': item.partNo || '',
                    '構成品目内容': item.description || '',
                    '組み立て品当たり数量': item.qty || 1
                });
            });

            if (!hasLinks) {
                allRows.push({
                    '製品ATJ品番': bom.topPartNo || '',
                    '製品品目内容': bom.description || bom.name || '',
                    '親品目ATJ品番': '',
                    '親品目内容': '',
                    '構成品ATJ品番': '',
                    '構成品目内容': '',
                    '組み立て品当たり数量': ''
                });
            }
        });

        const ws = XLSX.utils.json_to_sheet(allRows);
        XLSX.utils.book_append_sheet(wb, ws, 'Batch_BOM_Export');

        const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `BOM_Archive_${new Date().toISOString().split('T')[0]}.xlsx`;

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
            return; // Abort silently if user cancelled
        }

        notify(t('bom.exportedAll', { count: bomList.length }, language));
    };

    const handleUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const wb = XLSX.read(data, { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const json = parseSpreadsheetRows(
                    XLSX.utils.sheet_to_json(ws, { defval: '' })
                );
                if (json.length === 0) { notify(t('bom.noDataInFile', {}, language)); return; }

                const rawHeaders = Object.keys(json[0]);
                const analysis = analyzeHeaders(rawHeaders, 'bom', {
                    contentAware: true,
                    sampleRows: json,
                });

                if (analysis.suggestions.length > 0 || analysis.unmapped.length > 0) {
                    // Show mapping preview for user review
                    setColumnMappingState({
                        headers: rawHeaders, ...analysis,
                        rawJson: json, fileName: file.name,
                        rowCount: json.length, mode: 'bom'
                    });
                } else {
                    // All columns mapped perfectly — import directly
                    const newItems = applyBomMapping(json, rawHeaders, analysis.mapping);
                    if (newItems.length > 0) {
                        if (!validateImportedRows(newItems, 'BOM import')) return;
                        setEditItems([...editItems, ...newItems]);
                        notify(`Imported ${newItems.length} items`);
                    }
                }
            } catch (err) { console.error(err); notify(t('bom.errorParsingFile', {}, language)); }
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    };

    // Shared helper: apply confirmed BOM mapping to raw JSON rows
    const applyBomMapping = (json, headers, mapping) => {
        return json.map((row, i) => {
            const gv = (key) => {
                if (mapping[key] === undefined) return null;
                const headerName = headers[mapping[key]];
                return row[headerName] ?? null;
            };
            return {
                id: Date.now() + i, level: Number(gv('level')) || 1, altGroup: null,
                partNo: String(gv('partNo') || ''),
                mpn: String(gv('mpn') || ''),
                description: String(gv('description') || ''),
                qty: Number(gv('qty')) || 1,
                unit: String(gv('unit') || 'pcs'),
                unitPrice: Number(gv('unitPrice')) || 0,
                currency: String(gv('currency') || 'JPY'),
                remark: String(gv('remark') || ''),
            };
        });
    };

    // Callback when user confirms column mapping in the preview modal
    const handleMappingConfirm = (finalMapping) => {
        const state = columnMappingState;
        if (!state) return;

        if (state.mode === 'bom') {
            const newItems = applyBomMapping(state.rawJson, state.headers, finalMapping);
            if (newItems.length > 0) {
                if (!validateImportedRows(newItems, 'BOM import')) {
                    setColumnMappingState(null);
                    return;
                }
                setEditItems(prev => [...prev, ...newItems]);
                notify(`Imported ${newItems.length} items`);
            }
        } else if (state.mode === 'bomBatch') {
            processBatchUploadFromMapping(state.rawJson, state.headers, finalMapping);
        }
        setColumnMappingState(null);
    };

    const handleBatchUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const wb = XLSX.read(data, { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const json = parseSpreadsheetRows(
                    XLSX.utils.sheet_to_json(ws, { defval: '' })
                );
                if (json.length === 0) { notify(t('bom.noDataInFile', {}, language)); return; }

                const rawHeaders = Object.keys(json[0]);
                const analysis = analyzeHeaders(rawHeaders, 'bomBatch');

                if (analysis.suggestions.length > 0 || analysis.unmapped.length > 0) {
                    setColumnMappingState({
                        headers: rawHeaders, ...analysis,
                        rawJson: json, fileName: file.name,
                        rowCount: json.length, mode: 'bomBatch'
                    });
                    reader.readAsArrayBuffer = null; // prevent re-read
                    e.target.value = '';
                    return;
                }

                // All columns auto-mapped: proceed directly
                await processBatchUploadFromMapping(json, rawHeaders, analysis.mapping);

            } catch (err) {
                console.error(err);
                notify(`Batch upload failed: ${describeBomWriteError(err)}`);
            }
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    };

    // Shared batch upload processor using confirmed mapping
    const processBatchUploadFromMapping = async (json, headers, mapping) => {
        const BATCH_SIZE = 40;
        try {
            setBatchUploadState({ phase: 'preparing', current: 0, total: json.length, message: 'Reading upload file...', status: 'running' });
            await yieldToBrowser();
            const bomsToCreate = {};

            json.forEach((row, rowIndex) => {
                const gv = (key) => {
                    if (mapping[key] === undefined) return null;
                    const headerName = headers[mapping[key]];
                    return row[headerName] ?? null;
                };

                const productPN = String(gv('productPN') || '').trim();
                if (!productPN) return;

                const productDesc = String(gv('productDesc') || '').trim();
                const parentPN = String(gv('parentPN') || '').trim();
                const parentDesc = String(gv('parentDesc') || '').trim();
                const componentPN = String(gv('componentPN') || '').trim();
                const componentDesc = String(gv('componentDesc') || '').trim();
                const qty = Number(gv('qty')) || 1;

                if (!bomsToCreate[productPN]) {
                    bomsToCreate[productPN] = {
                        topPartNo: productPN,
                        name: productDesc || productPN,
                        description: productDesc || '',
                        links: []
                    };
                }

                if (parentPN && componentPN) {
                    bomsToCreate[productPN].links.push({
                        parent: parentPN,
                        parentDesc: parentDesc,
                        child: componentPN,
                        childDesc: componentDesc,
                        qty: qty
                    });
                }

                if ((rowIndex + 1) % 5000 === 0 || rowIndex === json.length - 1) {
                    setBatchUploadState({
                        phase: 'preparing',
                        current: rowIndex + 1,
                        total: json.length,
                        message: 'Analyzing BOM rows...',
                        status: 'running'
                    });
                }
            });

            console.log('--- bomsToCreate Map ---', bomsToCreate);

            const newBomsCount = Object.keys(bomsToCreate).length;
            if (newBomsCount === 0) {
                notify('No valid BOM data found in file.');
                return;
            }

            setBatchUploadState({ phase: 'building', current: 0, total: newBomsCount, message: 'Building BOM structures...', status: 'running' });
            await yieldToBrowser();

            let itemIdCounter = Date.now();
            // Check existing BOMs to reuse IDs for same topPartNo (prevent duplicates on re-upload)
            const existingBoms = await BOMService.getAll();
            const existingByTopPn = new Map(existingBoms.map(b => [String(b.topPartNo || '').toLowerCase().trim(), b.id]));
            const topPNs = Object.keys(bomsToCreate);
            const needNewIds = topPNs.filter(pn => !existingByTopPn.has(pn.toLowerCase().trim()));
            const newBomIds = needNewIds.length > 0 ? await BOMService.nextIds(needNewIds.length) : [];
            const newIdMap = Object.fromEntries(needNewIds.map((pn, i) => [pn.toLowerCase().trim(), newBomIds[i]]));
            const pendingBoms = [];

            for (const [index, bomData] of Object.values(bomsToCreate).entries()) {
                const links = bomData.links;
                if (links.length === 0) continue;

                // Build adjacency list for tree
                const adj = {};
                const nodeMap = {};

                // Always add top-level node
                nodeMap[bomData.topPartNo] = { partNo: bomData.topPartNo, description: bomData.description };

                links.forEach(link => {
                    if (!adj[link.parent]) adj[link.parent] = [];
                    adj[link.parent].push({ partNo: link.child, qty: link.qty, description: link.childDesc });

                    // Populate nodemap
                    if (!nodeMap[link.parent]) nodeMap[link.parent] = { partNo: link.parent, description: link.parentDesc };
                    if (!nodeMap[link.child]) nodeMap[link.child] = { partNo: link.child, description: link.childDesc };
                });

                const items = [];
                // Start from Top Level Product
                const rootNode = nodeMap[bomData.topPartNo];
                items.push({
                    id: itemIdCounter++, level: 1, altGroup: null,
                    partNo: rootNode.partNo, description: rootNode.description,
                    qty: 1, unit: 'pcs', remark: ''
                });

                // Set to avoid duplicates and infinite loops
                const traversedPNs = new Set();
                traversedPNs.add(bomData.topPartNo);

                const traverse = (partNo, currentLevel) => {
                    if (currentLevel > 20) return; // Prevent excessive recursion depth

                    const children = adj[partNo] || [];
                    children.forEach(child => {
                        items.push({
                            id: itemIdCounter++, level: currentLevel + 1, altGroup: null,
                            partNo: child.partNo, description: child.description,
                            qty: child.qty, unit: 'pcs', remark: ''
                        });
                        traversedPNs.add(child.partNo);
                        traverse(child.partNo, currentLevel + 1);
                    });
                };

                traverse(bomData.topPartNo, 1);

                // Optional: Check if there are completely disconnected header nodes
                let addedDisconnected = false;
                let safetyCounter = 0;
                while (Object.keys(adj).some(p => !traversedPNs.has(p)) && safetyCounter < 100) {
                    safetyCounter++;
                    for (const p of Object.keys(adj)) {
                        if (!traversedPNs.has(p)) {
                            items.push({
                                id: itemIdCounter++, level: 2, altGroup: null,
                                partNo: p, description: nodeMap[p]?.description || '',
                                qty: 1, unit: 'pcs', remark: '[Disconnected Header]'
                            });
                            traversedPNs.add(p);
                            traverse(p, 2);
                            addedDisconnected = true;
                        }
                    }
                }

                if (items.length > 0) {
                    const pnKey = bomData.topPartNo.toLowerCase().trim();
                    const resolvedId = existingByTopPn.get(pnKey) || newIdMap[pnKey];
                    pendingBoms.push({
                        id: resolvedId,
                        name: bomData.name,
                        topPartNo: bomData.topPartNo,
                        description: bomData.description,
                        version: 'V1',
                        changeLog: [{
                            version: 'V1', date: new Date().toISOString(),
                            user: user?.name || 'Batch Upload',
                            action: 'CREATE', summary: `${items.length} items from batch upload`
                        }],
                        items: items,
                        savedBy: user?.name || 'Batch Upload'
                    });
                    setBatchUploadState({
                        phase: 'building',
                        current: index + 1,
                        total: newBomsCount,
                        message: 'Building BOM structures...',
                        status: 'running'
                    });
                    if ((index + 1) % 25 === 0) await yieldToBrowser();
                }
            }

            if (pendingBoms.length > 0) {
                const totalBoms = pendingBoms.length;
                let savedCount = 0;

                for (let i = 0; i < pendingBoms.length; i += BATCH_SIZE) {
                    const chunk = pendingBoms.slice(i, i + BATCH_SIZE);
                    setBatchUploadState({
                        phase: 'saving',
                        current: savedCount,
                        total: totalBoms,
                        message: `Saving BOMs... (${savedCount}/${totalBoms})`,
                        status: 'running'
                    });
                    await yieldToBrowser();
                    await BOMService.importMany(chunk);
                    savedCount += chunk.length;
                }

                pendingBoms.forEach((bom) => {
                    AuditService.logAction(user?.name || 'Unknown', 'SAVE_BOM', bom.id, `Batch Uploaded ${(bom.items || []).length} items`);
                });
                await refreshList();
                notify(t('bom.batchImportSuccess', { count: pendingBoms.length }, language));
                setBatchUploadState({
                    phase: 'done',
                    current: totalBoms,
                    total: totalBoms,
                    message: `Upload complete: ${totalBoms} BOM(s) imported.`,
                    status: 'success'
                });
            } else {
                notify('No valid components found in file to create BOMs.');
                setBatchUploadState({
                    phase: 'done',
                    current: 0,
                    total: 0,
                    message: 'No valid components found in file to create BOMs.',
                    status: 'error'
                });
            }

        } catch (err) {
            console.error(err);
            notify(`Batch upload failed: ${describeBomWriteError(err)}`);
            setBatchUploadState((prev) => ({
                phase: 'error',
                current: prev?.current || 0,
                total: prev?.total || 0,
                message: `Batch upload failed: ${describeBomWriteError(err)}`,
                status: 'error'
            }));
        }
    };

    // ─── Paste from clipboard ─────────────────────────
    const handlePaste = () => {
        if (!pasteContent.trim()) return;
        const lines = pasteContent.trim().split('\n');
        if (lines.length < 2) { notify(t('bom.noDataRows', {}, language)); return; }
        const rawHeaders = lines[0].split('\t').map(h => h.trim());

        // Use ColumnMapper for consistent header matching
        const analysis = analyzeHeaders(rawHeaders, 'bom');
        const finalMapping = { ...analysis.mapping };
        // Auto-accept all suggestions for paste (simpler flow)
        analysis.suggestions.forEach(s => { finalMapping[s.suggestedField] = s.headerIndex; });

        const gv = (cols, key) => finalMapping[key] !== undefined ? (cols[finalMapping[key]] || '').trim() : '';
        const newItems = [];
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split('\t');
            if (cols.length < 2) continue;
            newItems.push({
                id: Date.now() + i, level: Number(gv(cols, 'level')) || 1, altGroup: null,
                partNo: gv(cols, 'partNo'), mpn: gv(cols, 'mpn'),
                description: gv(cols, 'description'),
                qty: Number(gv(cols, 'qty')) || 1, unit: gv(cols, 'unit') || 'pcs',
                unitPrice: Number(gv(cols, 'unitPrice')) || 0,
                currency: gv(cols, 'currency') || 'JPY',
                remark: gv(cols, 'remark'),
            });
        }
        if (newItems.length > 0) {
            setEditItems([...editItems, ...newItems]);
            notify(`Pasted ${newItems.length} items`);
        } else {
            notify(t('bom.noValidRows', {}, language));
        }
        setShowPasteModal(false);
        setPasteContent('');
    };

    // ─── Duplicate PN check ────────────────────────────
    // Find duplicate partNos under the same parent within the BOM
    const findDuplicateParts = (items) => {
        const parentMap = {}; // { partNo -> parentKey[] }
        let currentParent = 'ROOT';
        const parentStack = [{ level: 0, partNo: 'ROOT' }];
        const dups = [];
        for (const item of items) {
            if (!item.partNo) continue;
            const level = item.level || 1;
            // Update parent stack
            while (parentStack.length > 1 && parentStack[parentStack.length - 1].level >= level) parentStack.pop();
            currentParent = parentStack[parentStack.length - 1].partNo;
            const key = `${currentParent}::${item.partNo}`;
            if (parentMap[key] && !item.altGroup) {
                dups.push({ partNo: item.partNo, parent: currentParent === 'ROOT' ? 'Top Level' : currentParent });
            } else {
                parentMap[key] = true;
            }
            parentStack.push({ level, partNo: item.partNo });
        }
        return dups;
    };

    // ─── Render ───────────────────────────────────────
    if (loading) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', minHeight: '400px', width: '100%' }}>
                <RefreshCw className="animate-spin" size={48} color="var(--accent)" style={{ marginBottom: '1.5rem', opacity: 0.8 }} />
                <h2 style={{ fontSize: '1.25rem', fontWeight: '600', color: 'var(--text-primary)' }}>{t('bom.loadingData', {}, language)}</h2>
                <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>{t('bom.loadingSubtext', {}, language)}</p>
            </div>
        );
    }

    if (error && !bomList.length && !selectedBom) {
        return (
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', minHeight: '400px', width: '100%', padding: '2rem' }}>
                <AlertCircle size={48} color="var(--danger)" style={{ marginBottom: '1.5rem', opacity: 0.8 }} />
                <h2 style={{ fontSize: '1.25rem', fontWeight: '600', color: 'var(--danger)' }}>{t('bom.errorTitle', {}, language)}</h2>
                <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem', marginBottom: '1.5rem', maxWidth: '400px', textAlign: 'center' }}>{error}</p>
                <button onClick={refreshList} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <RefreshCw size={16} /> {t('common.tryAgain', {}, language)}
                </button>
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', gap: '1.5rem', height: 'calc(100vh - 5.5rem)', alignItems: 'stretch', position: 'relative' }}>
            {/* Column Mapping Preview Modal */}
            {columnMappingState && (
                <ColumnMappingPreview
                    headers={columnMappingState.headers}
                    mapping={columnMappingState.mapping}
                    suggestions={columnMappingState.suggestions}
                    unmapped={columnMappingState.unmapped}
                    fieldDefs={columnMappingState.fieldDefs}
                    rowCount={columnMappingState.rowCount}
                    fileName={columnMappingState.fileName}
                    onConfirm={handleMappingConfirm}
                    onCancel={() => setColumnMappingState(null)}
                />
            )}
            {/* Module Import Modal */}
            {showModuleModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => setShowModuleModal(false)}>
                    <div className="glass-card" style={{ padding: '1.5rem', width: '420px', maxHeight: '70vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ fontSize: '1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <ArrowDownToLine size={18} color="var(--accent)" /> {t('bom.importModuleTitle', {}, language)}
                            </h3>
                            <button onClick={() => setShowModuleModal(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                            {t('bom.importModuleDesc', { level: moduleInsertLevel }, language)}
                        </p>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {bomList.filter(b => b.id !== selectedBom?.id).length === 0 && (
                                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '1.5rem' }}>{t('bom.noOtherBoms', {}, language)}</p>
                            )}
                            {bomList.filter(b => b.id !== selectedBom?.id).map(bom => (
                                <div key={bom.id} onClick={() => importModule(bom)}
                                    style={{ padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'white', transition: 'all 0.15s' }}
                                    onMouseEnter={e => e.currentTarget.style.background = 'var(--accent-subtle)'}
                                    onMouseLeave={e => e.currentTarget.style.background = 'white'}>
                                    <div style={{ fontWeight: '600', fontSize: '0.85rem' }}>{bom.topPartNo || bom.id}</div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{bom.name || t('bom.untitled', {}, language)} · {(bom.items || []).length} items · {bom.version || 'V1'}</div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Paste Modal */}
            {showPasteModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => setShowPasteModal(false)}>
                    <div className="glass-card" style={{ padding: '1.5rem', width: '600px', maxHeight: '70vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <h3 style={{ fontSize: '1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Clipboard size={18} color="var(--accent)" /> {t('bom.pasteModalTitle', {}, language)}
                            </h3>
                            <button onClick={() => setShowPasteModal(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
                        </div>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                            {t('bom.pasteModalDesc', {}, language).split('\n').map((line, i) => <span key={i}>{line}{i === 0 && <br />}</span>)}
                        </p>
                        <textarea
                            value={pasteContent}
                            onChange={e => setPasteContent(e.target.value)}
                            onPaste={e => { e.preventDefault(); setPasteContent(e.clipboardData.getData('text/plain')); }}
                            placeholder={t('bom.pasteDataPlaceholder', {}, language)}
                            style={{ width: '100%', minHeight: '180px', padding: '0.75rem', fontFamily: 'monospace', fontSize: '0.78rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', resize: 'vertical', color: 'var(--text-primary)' }}
                        />
                        {pasteContent && (
                            <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
                                {t('bom.pasteRowsDetected', { count: pasteContent.trim().split('\n').length - 1 }, language)}
                            </p>
                        )}
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
                            <button onClick={() => { setShowPasteModal(false); setPasteContent(''); }} className="btn-secondary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={handlePaste} className="btn-primary" style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>{t('common.import', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Left: BOM List */}
            <div style={{ width: editing ? '300px' : '100%', minWidth: '300px', transition: 'width 0.3s' }}>
                <div className="glass-card" style={{ padding: '1.25rem', height: '100%', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h2 style={{ fontSize: '1.05rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <Layers size={18} color="var(--accent)" /> {t('bom.library', {}, language)}
                        </h2>
                        {error && <div style={{ fontSize: '0.75rem', color: '#ef4444', background: 'rgba(239,68,68,0.1)', padding: '0.2rem 0.6rem', borderRadius: '4px' }}>{error}</div>}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            {(user?.role === 'admin' || user?.role === 'pm') && (
                                <button onClick={(e) => {
                                    console.log("[BOMManagement] Re-sync button clicked");
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setTimeout(() => setShowConfirmModal(true), 50);
                                }}
                                    type="button"
                                    disabled={loading}
                                    className="btn-secondary"
                                    style={{ padding: '0.35rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem', opacity: loading ? 0.7 : 1 }}
                                    title={t('bom.reevaluatePrices', {}, language)}>
                                    <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                                    {loading && <span>...</span>}
                                </button>
                            )}
                            {user?.permissions?.canViewPrices && (
                                <select value={displayCurrency} onChange={e => setDisplayCurrency(e.target.value)}
                                    style={{
                                        padding: '0.2rem 0.4rem', borderRadius: '4px', border: '1px solid var(--glass-border)',
                                        background: 'var(--secondary)', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: '600'
                                    }}>
                                    <option value="USD">USD</option>
                                    <option value="JPY">JPY</option>
                                </select>
                            )}
                            {canEdit && (
                                <button onClick={createNewBom} className="btn-primary" style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <Plus size={13} /> {t('bom.newBom', {}, language)}
                                </button>
                            )}
                        </div>
                    </div>

                    {!editing && (
                        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem' }}>
                            <div style={{ flex: 1, padding: '1rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)' }}>
                                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{t('bom.totalBoms', {}, language)}</p>
                                <p style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)' }}>{bomList?.length || 0}</p>
                            </div>
                            <div style={{ flex: 1, padding: '1rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)' }}>
                                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{t('bom.totalComponents', {}, language)}</p>
                                <p style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                    {(bomList || []).reduce((acc, bom) => acc + (bom?.items?.length || 0), 0)}
                                </p>
                            </div>
                            <div style={{ flex: 1, padding: '1rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)' }}>
                                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>{t('bom.recentlyUpdated', {}, language)}</p>
                                <p style={{ fontSize: '1.4rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                    {(() => {
                                        try {
                                            return (bomList || []).filter(b => b?.updatedAt && new Date(b.updatedAt) > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)).length;
                                        } catch (e) { return 0; }
                                    })()}
                                </p>
                            </div>
                        </div>
                    )}

                    <div style={{ position: 'relative', marginBottom: '0.75rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                            <Search size={13} style={{ position: 'absolute', left: '0.5rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', zIndex: 1 }} />
                            <input
                                type="text"
                                value={searchInput}
                                onChange={e => {
                                    setSearchInput(e.target.value);
                                    setSearchKw(e.target.value);
                                    setShowSuggestions(true);
                                }}
                                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                                onFocus={() => setShowSuggestions(true)}
                                placeholder={t('bom.searchBoms', {}, language)}
                                style={{ width: '100%', paddingLeft: '1.8rem', padding: '0.4rem 0.6rem 0.4rem 1.8rem', fontSize: '0.82rem', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', background: 'var(--secondary)' }}
                            />
                            {showSuggestions && searchSuggestions.length > 0 && (
                                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid var(--glass-border)', borderRadius: 4, boxShadow: '0 4px 12px rgba(0,0,0,0.12)', zIndex: 100, maxHeight: 200, overflowY: 'auto' }}>
                                    {searchSuggestions.map(b => (
                                        <div
                                            key={b.id}
                                            onMouseDown={() => {
                                                setSearchInput(b.topPartNo || b.id);
                                                setSearchKw(b.topPartNo || b.id);
                                                setShowSuggestions(false);
                                            }}
                                            style={{ padding: '6px 10px', cursor: 'pointer', fontSize: '0.8rem', borderBottom: '1px solid #f0f0f0' }}
                                            onMouseEnter={e => e.currentTarget.style.background = '#f5f5f5'}
                                            onMouseLeave={e => e.currentTarget.style.background = ''}
                                        >
                                            <span style={{ fontWeight: 600 }}>{b.topPartNo}</span>
                                            {b.name && <span style={{ color: '#888', marginLeft: 6 }}>{b.name}</span>}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        {isAdmin && bomList.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: 'var(--text-muted)', cursor: 'pointer', userSelect: 'none' }}>
                                    <input type="checkbox" checked={selectedBomIds.length === bomList.length && bomList.length > 0} onChange={toggleSelectAll}
                                        style={{ accentColor: 'var(--accent)' }} />
                                    {t('bom.selectAll', {}, language)}
                                </label>
                                {selectedBomIds.length >= 2 && (
                                    <button onClick={openCompare} className="btn-secondary"
                                        style={{ padding: '0.35rem 0.6rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.2rem', cursor: 'pointer', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'white' }}>
                                        <ArrowRightLeft size={12} />
                                        {t('common.compare', {}, language)}
                                    </button>
                                )}
                                {selectedBomIds.length > 0 && (
                                    <button onClick={() => setSelectedBomIds([])} className="btn-secondary"
                                        style={{ padding: '0.35rem 0.6rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.2rem', borderRadius: '4px', border: '1px solid var(--glass-border)', background: 'white', cursor: 'pointer' }}>
                                        <X size={12} />
                                        {t('bom.clearSelection', {}, language)}
                                    </button>
                                )}
                                {selectedBomIds.length > 0 && (
                                    <button onClick={() => setShowBatchDeleteModal(true)} className="btn-danger"
                                        style={{ padding: '0.35rem 0.6rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.2rem', background: 'var(--danger)', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                                        <Trash2 size={12} />
                                        {t('bom.deleteSelected', { count: selectedBomIds.length }, language)}
                                    </button>
                                )}
                                {selectedBomIds.length === 0 && (
                                <button onClick={() => setShowClearAllModal(true)}
                                    style={{ padding: '0.35rem 0.6rem', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.2rem', background: '#7f1d1d', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', opacity: 0.85 }}>
                                    <Trash2 size={12} />
                                    {t('bom.clearAllBoms', {}, language)}
                                </button>
                                )}
                            </div>
                        )}
                    </div>

                    {batchUploadState && (
                        <div style={{
                            marginBottom: '0.75rem',
                            padding: '0.75rem 0.9rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--glass-border)',
                            background: batchUploadState.status === 'error'
                                ? 'rgba(239, 68, 68, 0.08)'
                                : batchUploadState.status === 'success'
                                    ? 'rgba(34, 197, 94, 0.12)'
                                    : 'rgba(59, 130, 246, 0.08)',
                            color: 'var(--text-primary)'
                        }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <RefreshCw size={14} className={batchUploadState.status === 'running' ? 'animate-spin' : ''} color="var(--accent)" />
                                    <strong style={{ fontSize: '0.82rem' }}>{batchUploadState.message}</strong>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        {batchUploadState.current}/{batchUploadState.total}
                                    </span>
                                    {batchUploadState.status !== 'running' && (
                                        <button
                                            onClick={() => setBatchUploadState(null)}
                                            style={{ border: 'none', background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                                            title={t('common.dismiss', {}, language)}
                                        >
                                            <X size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem', overflowY: 'auto', minHeight: '10rem', position: 'relative' }}>
                        {loading && bomList.length === 0 && (
                            <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                                <RefreshCw className="animate-spin" size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} color="var(--accent)" />
                                <p>{t('bom.loadingBoms', {}, language)}</p>
                            </div>
                        )}
                        {!loading && bomList.length === 0 && (
                            <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', textAlign: 'center', padding: '2rem 0' }}>{t('bom.noBomsYet', {}, language)}</p>
                        )}
                        {(() => {
                            // Layout as grid if not editing
                            const gridStyle = !editing ? {
                                display: 'grid',
                                gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                                gap: '0.75rem'
                            } : { display: 'flex', flexDirection: 'column', gap: '0.4rem' };

                            return (
                                 <div style={gridStyle}>
                                    {(bomList || []).map(bom => {
                                        if (!bom) return null;
                                        let bomCostUSD = 0;
                                        try {
                                            const items = Array.isArray(bom.items) ? bom.items : [];
                                            items.forEach(item => {
                                                if (!item) return;
                                                if (item.altGroup && Number(item.qty) === 0) return;
                                                const key = String(item.partNo || item.mpn || '').toLowerCase().trim();
                                                const itemUSD = materialPrices[key] ?? CurrencyService.convert(Number(item.unitPrice) || 0, item.currency || 'USD', 'USD', currentRate);
                                                bomCostUSD += (Number(item.qty) || 0) * itemUSD;
                                            });
                                        } catch (e) {
                                            console.warn("Error calculating cost for BOM:", bom.id, e);
                                        }
                                        
                                        const displayCost = CurrencyService.convert(bomCostUSD, 'USD', displayCurrency, currentRate);

                                        const isSelected = (selectedBomIds || []).includes(bom.id);
                                        return (
                                            <div key={bom.id} onClick={() => openBom(bom)}
                                                style={{
                                                    padding: '0.65rem 0.8rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                                                    border: selectedBom?.id === bom.id ? '2px solid var(--accent)' : isSelected ? '1px solid var(--accent-subtle)' : '1px solid var(--glass-border)',
                                                    background: selectedBom?.id === bom.id ? 'var(--accent-subtle)' : isSelected ? 'rgba(59, 130, 246, 0.05)' : 'white',
                                                    transition: 'all 0.15s',
                                                    position: 'relative',
                                                    boxShadow: isSelected ? '0 0 0 1px var(--accent-subtle)' : 'none'
                                                }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <span style={{ fontWeight: '600', fontSize: '0.82rem', color: 'var(--text-primary)' }}>{bom.id}</span>
                                                    <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                                                        <span style={{ fontSize: '0.6rem', padding: '0.1rem 0.3rem', background: 'var(--accent-subtle)', color: 'var(--accent)', borderRadius: '3px', fontWeight: '700' }}>{bom.version || 'V1'}</span>
                                                        <span style={{
                                                            fontSize: '0.55rem', padding: '0.1rem 0.35rem', borderRadius: '3px', fontWeight: '700', textTransform: 'uppercase',
                                                            background: bom.status === 'MP' ? 'rgba(34, 197, 94, 0.1)' :
                                                                bom.status === 'EOL' ? 'rgba(239, 68, 68, 0.1)' :
                                                                    bom.status === 'Prototype' ? 'rgba(107, 114, 128, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                                                            color: bom.status === 'MP' ? 'var(--success)' :
                                                                bom.status === 'EOL' ? 'var(--danger)' :
                                                                    bom.status === 'Prototype' ? 'var(--text-muted)' : 'var(--accent)'
                                                        }}>
                                                            {bom.status || 'Prototype'}
                                                        </span>
                                                        {isAdmin && (
                                                            <div onClick={e => e.stopPropagation()} style={{ display: 'flex', alignItems: 'center' }}>
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isSelected}
                                                                    onChange={() => toggleSelectBom(bom.id)}
                                                                    style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: 'var(--accent)' }}
                                                                />
                                                            </div>
                                                        )}
                                                        {canEdit && (
                                                            <button onClick={(e) => { e.stopPropagation(); deleteBom(bom.id); }}
                                                                style={{ background: 'var(--danger-bg)', color: 'var(--danger)', padding: '0.15rem', borderRadius: '3px', border: 'none', cursor: 'pointer' }}>
                                                                <Trash2 size={11} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>{bom.topPartNo || 'No PN'} — {bom.name || t('bom.untitled', {}, language)}</p>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.2rem' }}>
                                                    <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{(bom.items || []).length} items</p>
                                                    {user?.permissions?.canViewPrices && (
                                                        <p style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--accent)' }}>UP: {CurrencyService.formatPrice(displayCost, displayCurrency)}</p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })()}
                    </div>

                    {canEdit && (
                        <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--glass-border)', display: 'flex', gap: '0.75rem' }}>
                            <button
                                disabled={batchUploadState?.status === 'running'}
                                onClick={() => batchUploadRef.current.click()}
                                className="btn-secondary"
                                style={{ flex: 1, padding: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: '600', opacity: batchUploadState?.status === 'running' ? 0.7 : 1 }}
                            >
                                <Upload size={14} /> {t('bom.batchUpload', {}, language)}
                            </button>
                            <input type="file" accept=".xlsx,.xls,.csv" onChange={handleBatchUpload} style={{ display: 'none' }} ref={batchUploadRef} />

                            <button onClick={handleBatchExportExcel} className="btn-secondary" style={{ flex: 1, padding: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: '600' }}>
                                <Download size={14} /> {t('bom.batchDownload', {}, language)}
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Right: BOM Editor */}
            {editing && (
                <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
                    <div className="glass-card" style={{ padding: '1.25rem', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                        {notification && (
                            <div style={{ background: 'var(--success-bg)', color: 'var(--success)', padding: '0.5rem 0.8rem', borderRadius: 'var(--radius-sm)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: '500' }}>
                                <Save size={14} /> {notification}
                            </div>
                        )}

                        {/* BOM Header */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', marginBottom: '1rem', padding: '1rem', background: 'var(--secondary)', borderRadius: 'var(--radius)', border: '1px solid var(--glass-border)' }}>
                            <div>
                                <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.bomId', {}, language)}</p>
                                <p style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)' }}>{selectedBom?.id}</p>
                            </div>
                            <div>
                                <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.bomName', {}, language)}</p>
                                <input value={editName} onChange={e => setEditName(e.target.value)} placeholder={t('bom.assemblyNamePlaceholder', {}, language)} readOnly={!canEdit}
                                    style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)', width: '160px' }} />
                            </div>
                            <div>
                                <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.topLevelPartNo', {}, language)}</p>
                                <input value={editTopPartNo} onChange={e => setEditTopPartNo(e.target.value)} placeholder={t('bom.topLevelPartPlaceholder', {}, language)} readOnly={!canEdit}
                                    style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)', width: '140px' }} />
                                <input value={editDescription} onChange={e => setEditDescription(e.target.value)} placeholder={t('common.description', {}, language)} readOnly={!canEdit}
                                    style={{ display: 'block', background: 'transparent', border: 'none', padding: 0, fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.1rem', width: '200px' }} />
                            </div>
                            <div>
                                <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('common.version', {}, language)}</p>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                    <GitBranch size={14} color="#8b5cf6" />
                                    <input value={editVersion} onChange={e => setEditVersion(e.target.value)} readOnly={!canEdit}
                                        style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '0.95rem', color: '#8b5cf6', width: '50px' }} />
                                    {canEdit && (
                                        <button onClick={bumpVersion} title={t('bom.bumpVersion', {}, language)} style={{ background: 'rgba(139,92,246,0.1)', color: '#8b5cf6', padding: '0.2rem', borderRadius: '4px', border: 'none', cursor: 'pointer' }}>
                                            <RefreshCw size={12} />
                                        </button>
                                    )}
                                </div>
                                <div style={{ padding: '0 0.75rem', borderLeft: '1px solid var(--glass-border)', display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                                    <p style={{ fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('common.status', {}, language)}</p>
                                    <select value={editStatus} onChange={e => setEditStatus(e.target.value)} disabled={!canEdit}
                                        style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '0.82rem', color: 'var(--accent)', cursor: 'pointer', outline: 'none' }}>
                                        {['Prototype', 'EVT', 'DVT', 'PVT', 'MP', 'EOL'].map(s => <option key={s} value={s}>{s}</option>)}
                                    </select>
                                </div>
                            </div>
                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem', alignItems: 'flex-start' }}>
                                <button onClick={closeBom} title={t('common.close', {}, language)} style={{ background: 'var(--secondary)', border: '1px solid var(--glass-border)', padding: '0.35rem', borderRadius: '4px', cursor: 'pointer', color: 'var(--text-muted)' }}>
                                    <X size={14} />
                                </button>
                            </div>
                        </div>

                        {/* Toolbar */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                            <h3 style={{ fontSize: '0.9rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <FileText size={15} color="var(--accent)" /> {t('bom.structureCount', { count: editItems.length }, language)}
                            </h3>
                            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                                <div style={{ position: 'relative' }}>
                                    <Search size={11} style={{ position: 'absolute', left: '0.4rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                                    <input type="text" value={itemSearch} onChange={e => setItemSearch(e.target.value)} placeholder={t('common.filter', {}, language)}
                                        style={{ paddingLeft: '1.4rem', padding: '0.3rem 0.5rem 0.3rem 1.4rem', fontSize: '0.78rem', width: '120px', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', background: 'var(--secondary)' }} />
                                </div>
                                {canEdit && <input type="file" accept=".xlsx,.xls" onChange={handleUpload} style={{ display: 'none' }} ref={fileInputRef} />}
                                {canEdit && (
                                    <button onClick={() => setShowPasteModal(true)} className="btn-secondary" style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                        <Clipboard size={11} /> {t('bom.pasteBtn', {}, language)}
                                    </button>
                                )}
                                {canEdit && (
                                    <button onClick={() => fileInputRef.current.click()} className="btn-secondary" style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                        <Upload size={11} /> {t('common.import', {}, language)}
                                    </button>
                                )}
                                <button onClick={handleExport} className="btn-secondary" style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                    <Download size={11} /> {t('bom.exportBtn', {}, language)}
                                </button>
                                {canEdit && user?.permissions?.canViewPrices && (
                                    <button onClick={handleSyncPrices} className="btn-secondary" style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.3)' }} title={t('bom.syncLatestPrices', {}, language)} >
                                        <RefreshCw size={11} /> {t('bom.syncPricesBtn', {}, language)}
                                    </button>
                                )}
                                {canEdit && (
                                    <button onClick={addItem} className="btn-primary" style={{ padding: '0.3rem 0.5rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                        <Plus size={11} /> {t('bom.addItem', {}, language)}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Duplicate warning */}
                        {dupWarning && dupWarning.length > 0 && (
                            <div style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: '#ef4444' }}>
                                <AlertCircle size={14} /> {t('bom.duplicatePartsDetected', { parts: dupWarning.join(', ') }, language)}
                            </div>
                        )}

                        {/* Items Table */}
                        <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 23rem)', overflowY: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                                <thead>
                                    <tr style={{ borderBottom: '2px solid var(--glass-border)', color: 'var(--text-secondary)', fontSize: '0.72rem' }}>
                                        <th style={{ padding: '0.5rem 0.3rem', width: '55px' }}>{t('bom.colLvl', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', minWidth: '150px' }}>{t('bom.colAtjPn', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', minWidth: '130px' }}>{t('bom.colMpn', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', minWidth: '130px' }}>{t('common.description', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', width: '55px' }}>{t('common.qty', {}, language)}</th>
                                        {user?.permissions?.canViewPrices && (
                                            <>
                                                <th style={{ padding: '0.5rem 0.3rem', width: '120px' }}>{t('bom.colUnitPrice', {}, language)}</th>
                                                <th style={{ padding: '0.5rem 0.3rem', width: '90px' }}>{t('common.total', {}, language)}</th>
                                            </>
                                        )}
                                        <th style={{ padding: '0.5rem 0.3rem', width: '55px' }}>{t('common.unit', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', width: '110px' }}>{t('common.remark', {}, language)}</th>
                                        <th style={{ padding: '0.5rem 0.3rem', textAlign: 'center', width: '95px' }}>{t('common.actions', {}, language)}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(() => {
                                        const kw = itemSearch.trim().toLowerCase();
                                        const filtered = kw ? editItems.filter(i => (i.partNo || '').toLowerCase().includes(kw) || (i.mpn || '').toLowerCase().includes(kw) || (i.description || '').toLowerCase().includes(kw)) : editItems;
                                        return filtered.map(item => {
                                            const treeText = getTreePrefix(item, editItems);
                                            const alt = getAltLabel(item);
                                            const level = item.level || 1;
                                            const isAlt = !!item.altGroup;
                                            return (
                                                <tr key={item.id} style={{ borderBottom: '1px solid var(--glass-border)', background: isAlt ? 'rgba(245,158,11,0.03)' : 'transparent' }}>
                                                    <td style={{ padding: '0.35rem 0.25rem', verticalAlign: 'top' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.1rem' }}>
                                                            <span style={treeFont}>{treeText}</span>
                                                            <span style={levelBadge(level)}>{level}</span>
                                                            {alt && <span style={altBadgeStyle}>{alt}</span>}
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.3rem', position: 'relative', verticalAlign: 'top' }}>
                                                        <div style={{ position: 'relative' }}>
                                                            <input type="text" value={item.partNo} onChange={e => handlePartNoChange(item.id, e.target.value)}
                                                                onBlur={() => setTimeout(() => setSuggestions({ id: null, list: [] }), 200)}
                                                                readOnly={!canEdit}
                                                                style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} placeholder={t('bom.atjPn', {}, language)} />
                                                            {suggestions.id === item.id && suggestions.list.length > 0 && (
                                                                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', boxShadow: 'var(--shadow-lg)', zIndex: 100, maxHeight: '180px', overflowY: 'auto' }}>
                                                                    {suggestions.list.map(m => (
                                                                        <div key={m.partNo} onMouseDown={(e) => { e.preventDefault(); selectSuggestion(item.id, m); }}
                                                                            style={{ padding: '0.35rem 0.5rem', cursor: 'pointer', borderBottom: '1px solid var(--glass-border)', fontSize: '0.75rem', transition: 'background 0.15s' }}
                                                                            onMouseEnter={e => e.currentTarget.style.background = 'var(--accent-subtle)'}
                                                                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                            <div style={{ fontWeight: '600' }}>{m.mpn || m.partNo}</div>
                                                                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{m.description}</div>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.3rem', verticalAlign: 'top' }}>
                                                        <input type="text" value={item.mpn || ''} onChange={e => updateItem(item.id, 'mpn', e.target.value)} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} placeholder={t('common.mpn', {}, language)} />
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.3rem', verticalAlign: 'top' }}>
                                                        <input type="text" value={item.description} onChange={e => updateItem(item.id, 'description', e.target.value)} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} placeholder={t('common.description', {}, language)} />
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.3rem', verticalAlign: 'top' }}>
                                                        <input type="number" value={item.qty} onChange={e => updateItem(item.id, 'qty', e.target.value)} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem', color: isAlt && Number(item.qty) === 0 ? 'var(--text-muted)' : 'inherit' }} />
                                                    </td>
                                                    {user?.permissions?.canViewPrices && (
                                                        <>
                                                            <td style={{ padding: '0.4rem 0.3rem', verticalAlign: 'top' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                                                    <select
                                                                        value={item.currency || 'USD'}
                                                                        onChange={e => updateItem(item.id, 'currency', e.target.value)}
                                                                        disabled={!canEdit}
                                                                        style={{
                                                                            padding: '0.2rem',
                                                                            fontSize: '0.7rem',
                                                                            border: '1px solid var(--glass-border)',
                                                                            borderRadius: '3px',
                                                                            background: 'white',
                                                                            color: 'var(--text-primary)',
                                                                            width: '50px'
                                                                        }}
                                                                    >
                                                                        <option value="USD">USD</option>
                                                                        <option value="JPY">JPY</option>
                                                                    </select>
                                                                    <input type="number" step="0.0001" value={item.unitPrice || 0} onChange={e => updateItem(item.id, 'unitPrice', e.target.value)} readOnly={!canEdit}
                                                                        style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} />
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '0.4rem 0.3rem', fontWeight: '600', color: Number(item.qty) === 0 ? 'var(--text-muted)' : 'var(--accent)', fontSize: '0.8rem', verticalAlign: 'top' }}>
                                                                {CurrencyService.formatPrice(CurrencyService.convert((Number(item.unitPrice) || 0) * (Number(item.qty) || 0), item.currency || 'USD', displayCurrency, currentRate), displayCurrency)}
                                                            </td>
                                                        </>
                                                    )}
                                                    <td style={{ padding: '0.3rem 0.3rem', verticalAlign: 'top' }}>
                                                        <input type="text" value={item.unit || 'pcs'} onChange={e => updateItem(item.id, 'unit', e.target.value)} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} />
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.3rem', verticalAlign: 'top' }}>
                                                        <input type="text" value={item.remark || ''} onChange={e => updateItem(item.id, 'remark', e.target.value)} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }} placeholder={t('common.remark', {}, language)} />
                                                    </td>
                                                    <td style={{ padding: '0.3rem 0.2rem', textAlign: 'center', verticalAlign: 'top' }}>
                                                        {canEdit && (
                                                            <div style={{ display: 'flex', gap: '0.15rem', justifyContent: 'center' }}>
                                                                <button onClick={() => addChild(item.id)} title={t('bom.addChild', {}, language)} style={{ background: 'rgba(139,92,246,0.1)', color: '#8b5cf6', padding: '0.22rem', borderRadius: '3px', border: 'none', cursor: 'pointer' }}>
                                                                    <CornerDownRight size={11} />
                                                                </button>
                                                                <button onClick={() => openModuleImport(item.id)} title={t('bom.importModule', {}, language)} style={{ background: 'rgba(59,130,246,0.1)', color: '#3b82f6', padding: '0.22rem', borderRadius: '3px', border: 'none', cursor: 'pointer' }}>
                                                                    <ArrowDownToLine size={11} />
                                                                </button>
                                                                <button onClick={() => addAlternative(item.id)} title={t('bom.addAlternative', {}, language)} style={{ background: 'rgba(245,158,11,0.1)', color: '#d97706', padding: '0.22rem', borderRadius: '3px', border: 'none', cursor: 'pointer' }}>
                                                                    <Copy size={11} />
                                                                </button>
                                                                <button onClick={() => removeItem(item.id)} title={t('common.delete', {}, language)} style={{ background: 'var(--danger-bg)', color: 'var(--danger)', padding: '0.22rem', borderRadius: '3px', border: 'none', cursor: 'pointer' }}>
                                                                    <Trash2 size={11} />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        });
                                    })()}
                                </tbody>
                            </table>
                        </div>

                        {/* Change Log */}
                        {editChangeLog.length > 0 && (
                            <div style={{ marginTop: '1rem', padding: '0.75rem', background: 'var(--secondary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)' }}>
                                <h4 style={{ fontSize: '0.78rem', fontWeight: '600', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                    <GitBranch size={13} color="var(--text-muted)" /> {t('bom.changeLog', {}, language)}
                                </h4>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', maxHeight: '100px', overflowY: 'auto' }}>
                                    {editChangeLog.slice(-5).reverse().map((log, i) => (
                                        <div key={i} style={{ display: 'flex', gap: '0.5rem', padding: '0.2rem 0', borderBottom: '1px solid var(--glass-border)' }}>
                                            <span style={{ fontWeight: '600', color: '#8b5cf6' }}>{log.version}</span>
                                            <span>{log.action}</span>
                                            <span>{t('bom.changeLogBy', { user: log.user }, language)}</span>
                                            <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{new Date(log.date).toLocaleDateString()}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Footer */}
                        <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '2px solid var(--glass-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                {editItems?.length || 0} items · {new Set((editItems || []).filter(i => i?.altGroup).map(i => i.altGroup)).size} alt groups · Max Lvl {(() => {
                                    try {
                                        const lvls = (editItems || []).map(i => Number(i?.level) || 1);
                                        return lvls.length > 0 ? Math.max(...lvls) : 1;
                                    } catch (e) { return 1; }
                                })()}
                            </p>
                            {canEdit && (
                                <button onClick={saveBom} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 1rem', fontSize: '0.85rem' }}>
                                    <Save size={15} /> {t('bom.saveBom', {}, language)}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )
            }
            {/* Confirmation Modal for Re-evaluate Prices */}
            {
                showConfirmModal && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        onClick={() => setShowConfirmModal(false)}>
                        <div className="glass-card animate-scale-up" style={{ padding: '1.5rem', width: '400px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                            <div style={{ background: 'rgba(59, 130, 246, 0.1)', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                                <RefreshCw size={24} color="var(--accent)" />
                            </div>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.5rem' }}>{t('bom.reevaluateAllPrices', {}, language)}</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                                {t('bom.syncPricesWarning', {}, language)}
                            </p>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
                                <button onClick={() => setShowConfirmModal(false)} className="btn-secondary" style={{ flex: 1 }}>{t('common.cancel', {}, language)}</button>
                                <button onClick={handleReEvaluatePrices} className="btn-primary" style={{ flex: 1 }}>{t('bom.confirmUpdate', {}, language)}</button>
                            </div>
                        </div>
                    </div>
                )
            }
            {/* Clear All BOMs Modal — admin only */}
            {showClearAllModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    onClick={() => setShowClearAllModal(false)}>
                    <div className="glass-card animate-scale-up" style={{ padding: '1.5rem', width: '420px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <div style={{ background: 'rgba(127,29,29,0.12)', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                            <Trash2 size={24} color="#7f1d1d" />
                        </div>
                        <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.5rem' }}>{t('bom.clearAllTitle', {}, language)}</h3>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                            {t('bom.clearAllWarning', { count: allBoms.length }, language)}
                        </p>
                        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
                            <button onClick={() => setShowClearAllModal(false)} className="btn-secondary" style={{ flex: 1 }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={handleClearAllBoms}
                                style={{ flex: 1, background: '#7f1d1d', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer', padding: '0.5rem' }}>
                                {t('bom.clearAllConfirm', {}, language)}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Batch Delete Confirmation Modal */}
            {
                showBatchDeleteModal && (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', backdropFilter: 'blur(4px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        onClick={() => setShowBatchDeleteModal(false)}>
                        <div className="glass-card animate-scale-up" style={{ padding: '1.5rem', width: '400px', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                            <div style={{ background: 'rgba(239, 68, 68, 0.1)', width: '48px', height: '48px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                                <Trash2 size={24} color="var(--danger)" />
                            </div>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.5rem' }}>{t('bom.deleteSelectedTitle', { count: selectedBomIds.length }, language)}</h3>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
                                {t('bom.deleteSelectedWarning', {}, language)}
                            </p>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
                                <button onClick={() => setShowBatchDeleteModal(false)} className="btn-secondary" style={{ flex: 1 }}>{t('common.cancel', {}, language)}</button>
                                <button onClick={handleBatchDelete} className="btn-danger" style={{ flex: 1, background: 'var(--danger)', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>{t('bom.deleteBoms', {}, language)}</button>
                            </div>
                        </div>
                    </div>
                )
            }
            {
                showCompareModal && compareBoms.list?.length >= 2 && (
                    <BOMCompareModal
                        boms={compareBoms.list}
                        baselineId={compareBoms.baselineId}
                        initialTargetId={compareBoms.targetId}
                        onClose={() => setShowCompareModal(false)}
                        currentRate={currentRate}
                        displayCurrency={displayCurrency}
                    />
                )
            }
        </div >
    );
}
