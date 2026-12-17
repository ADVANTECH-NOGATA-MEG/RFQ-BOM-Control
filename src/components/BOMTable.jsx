import { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, Trash2, Save, FileText, Upload, AlertCircle, Clock, Tag, Layers, Search, Download, DollarSign, ChevronRight, Copy, CornerDownRight, BookOpen, X, RefreshCw } from 'lucide-react';
import * as XLSX from 'xlsx';
import { StorageService } from '../services/StorageService';
import { AuditService } from '../services/AuditService';
import { MaterialService } from '../services/MaterialService';
import { CurrencyService } from '../services/CurrencyService';
import { RoleService } from '../services/RoleService';
import { BOMService } from '../services/BOMService';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';

// ─── Tree prefix helpers ──────────────────────────────
function getTreePrefix(item, items) {
    const level = item.level || 1;
    if (level <= 1) return '';

    let prefix = '';
    // Build prefix from level 2 → current
    for (let l = 2; l <= level; l++) {
        if (l < level) {
            prefix += '│  ';
        } else {
            // Is this the last sibling at this level under the same parent?
            const isLast = isLastSibling(item, items);
            prefix += isLast ? '└ ' : '├ ';
        }
    }
    return prefix;
}

function isLastSibling(item, items) {
    const idx = items.indexOf(item);
    const level = item.level || 1;
    // Look forward for any sibling at same level before parent ends
    for (let i = idx + 1; i < items.length; i++) {
        const nextLevel = items[i].level || 1;
        if (nextLevel < level) return true; // parent boundary
        if (nextLevel === level) return false; // another sibling
    }
    return true;
}

// Alt group label
function getAltLabel(item) {
    if (!item.altGroup) return null;
    return `ALT-${item.altGroup}`;
}

export default function BOMTable({ initialData = null, onSave = null, onCancel = null }) {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [rfqId, setRfqId] = useState('');
    const [bomPartNo, setBomPartNo] = useState('');
    const [bomDescription, setBomDescription] = useState('');
    const [version, setVersion] = useState('V1');
    const [timestamp, setTimestamp] = useState('');
    const [items, setItems] = useState([
        { id: 1, level: 1, altGroup: null, partNo: 'RES-10K-0603', mpn: '', description: 'Resistor 10K Ohm 1/10W 0603', qty: 10, unitPrice: 0.05, currency: 'USD', total: 0.5, remark: '' },
        { id: 2, level: 1, altGroup: null, partNo: 'CAP-10UF-0805', mpn: '', description: 'Capacitor 10uF 16V 0805', qty: 5, unitPrice: 0.12, currency: 'USD', total: 0.6, remark: '' },
    ]);
    const [displayCurrency, setDisplayCurrency] = useState('USD');
    const [exchangeRateSnapshot, setExchangeRateSnapshot] = useState(() => CurrencyService.getCurrentRate());
    const exchangeRate = Number(exchangeRateSnapshot?.rate) || Number(CurrencyService.getCurrentRate().rate) || 150;
    const [itemSearch, setItemSearch] = useState('');
    const [librarySearch, setLibrarySearch] = useState('');
    const [libraryBoms, setLibraryBoms] = useState([]);
    const [error, setError] = useState(null);
    const [notification, setNotification] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [refreshingRate, setRefreshingRate] = useState(false);
    const [suggestions, setSuggestions] = useState({ id: null, list: [] });
    const [showBomLibrary, setShowBomLibrary] = useState(false);
    const [loadingLibrary, setLoadingLibrary] = useState(false);

    useEffect(() => {
        if (showBomLibrary) {
            setLoadingLibrary(true);
            BOMService.getAll()
                .then(setLibraryBoms)
                .catch(console.error)
                .finally(() => setLoadingLibrary(false));
        }
    }, [showBomLibrary]);

    const perms = user?.permissions || {};
    const canEdit = perms.canEditRFQ;
    const fileInputRef = useRef(null);
    const createdRef = useRef(false); // true once this form's new RFQ has been saved

    // Load BOM from library into RFQ
    const loadFromBomLibrary = (bom) => {
        if (!bom) return;
        setBomPartNo(bom.topPartNo || '');
        setBomDescription(bom.description || '');
        // Convert BOM items to RFQ items (add pricing fields)
        const rfqItems = (bom.items || []).map((item, i) => ({
            id: Date.now() + i,
            level: item.level || 1,
            altGroup: item.altGroup || null,
            partNo: item.partNo || '',
            mpn: item.mpn || '',
            description: item.description || '',
            qty: Number(item.qty) || 1,
            unitPrice: 0,
            currency: 'USD',
            total: 0,
            remark: item.remark || '',
        }));
        setItems(rfqItems);
        setShowBomLibrary(false);
        setNotification(`Loaded BOM "${bom.name || bom.id}" (${rfqItems.length} items)`);
        setTimeout(() => setNotification(null), 3000);
    };

    useEffect(() => {
        if (initialData) {
            setRfqId(initialData.id || '');
            setBomPartNo(initialData.bomPartNo || '');
            setBomDescription(initialData.bomDescription || '');
            setVersion(initialData.version || 'V1');
            setItems(initialData.items || []);
            setDisplayCurrency(initialData.displayCurrency || 'USD');
            setTimestamp(initialData.timestamp || new Date().toLocaleString());
            setExchangeRateSnapshot(initialData.exchangeRateSnapshot || CurrencyService.getCurrentRate());
        } else {
            const initNewRfq = async () => {
                setRfqId(await StorageService.getNextId());
                setTimestamp(new Date().toLocaleString());
                try {
                    setExchangeRateSnapshot(await CurrencyService.fetchTodayUsdJpyRate());
                } catch {
                    setExchangeRateSnapshot(CurrencyService.getCurrentRate());
                }
            };
            initNewRfq();
        }
    }, [initialData]);

    // ─── Grand Total (skip alt items with qty=0) ─────
    const grandTotal = items.reduce((sum, item) => {
        const converted = CurrencyService.convert(item.total || 0, item.currency || 'USD', displayCurrency, exchangeRate);
        return sum + converted;
    }, 0);

    // ─── Save ────────────────────────────────────────
    const handleSave = async () => {
        if (isSaving) return;
        try {
            setIsSaving(true);
            setError(null);
            const snapshotForSave = exchangeRateSnapshot || CurrencyService.getCurrentRate();
            const rfqData = {
                id: rfqId,
                bomPartNo,
                bomDescription,
                version,
                timestamp,
                displayCurrency,
                exchangeRateSnapshot: snapshotForSave,
                items,
                total: grandTotal,
                status: initialData?.status || 'draft',
                createdBy: initialData?.createdBy || user?.name || 'Unknown',
                savedBy: user?.name || 'Unknown'
            };
            // A brand-new RFQ must never overwrite one that someone else saved under the same id.
            const isNewRfq = !initialData && !createdRef.current;
            try {
                await StorageService.saveRFQ(rfqData, { timeoutMs: 12000, createOnly: isNewRfq });
            } catch (saveErr) {
                if (!(isNewRfq && saveErr?.status === 409)) throw saveErr;
                rfqData.id = await StorageService.getNextId();
                setRfqId(rfqData.id);
                await StorageService.saveRFQ(rfqData, { timeoutMs: 12000, createOnly: true });
            }
            createdRef.current = true;
            const savedRfqId = rfqData.id;
            CurrencyService.recordQuoteExchangeRate({
                rfqId: savedRfqId,
                version,
                rate: snapshotForSave.rate,
                currency: displayCurrency,
                total: grandTotal,
                status: rfqData.status,
                savedBy: rfqData.savedBy,
                recordedAt: new Date().toISOString(),
                snapshotKey: snapshotForSave.key
            });
            setExchangeRateSnapshot(snapshotForSave);

            AuditService.logAction(
                user?.name || 'Unknown',
                'SAVE_RFQ',
                `${savedRfqId} ${version}`,
                `${items.length} items, total: ${CurrencyService.formatPrice(grandTotal, displayCurrency)}`
            );

            // Auto-sync parts into materials (best-effort)
            for (const item of items) {
                if (item.partNo) {
                    await MaterialService.saveMaterial({
                        partNo: item.partNo,
                        mpn: item.mpn || '',
                        description: item.description || '',
                        currentPrice: Number(item.unitPrice) || 0,
                        currency: item.currency || 'USD',
                        unit: 'pcs',
                        category: 'General',
                    }, user?.name || 'System');
                }
            }

            setNotification(t('bom.quotationSaved', { rfqId: savedRfqId, version }, language));
            if (onSave) setTimeout(() => onSave(rfqData), 500);
            setTimeout(() => setNotification(null), 3000);
        } catch (err) {
            console.error('Save quotation failed:', err);
            setError(`Save quotation failed: ${err?.message || 'Unknown error'}`);
        } finally {
            setIsSaving(false);
        }
    };

    // ─── Export ───────────────────────────────────────
    const handleExportExcel = async () => {
        if (items.length === 0) return;
        const rows = items.map(item => ({
            'Level': item.level || 1,
            'Alt Group': item.altGroup || '',
            'ATJ PN': item.partNo || '',
            'MPN': item.mpn || '',
            'Description': item.description || '',
            'Qty': item.qty || 0,
            'Currency': item.currency || 'USD',
            'Unit Price': item.unitPrice || 0,
            [`Total (${displayCurrency})`]: CurrencyService.convert(item.total || 0, item.currency || 'USD', displayCurrency, exchangeRate),
            'Remark': item.remark || '',
        }));
        rows.push({ 'Level': '', 'Alt Group': '', 'ATJ PN': '', 'MPN': '', 'Description': '', 'Qty': '', 'Currency': '', 'Unit Price': `Grand Total (${displayCurrency}):`, [`Total (${displayCurrency})`]: grandTotal, 'Remark': '' });
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'BOM');

        const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `${rfqId}_${bomPartNo}_${version}.xlsx`;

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

        setNotification(t('bom.quotationExported', { rfqId, version }, language));
        setTimeout(() => setNotification(null), 3000);
    };

    // ─── Item Actions ────────────────────────────────
    const addItem = () => {
        setItems([...items, {
            id: Date.now(), level: 1, altGroup: null,
            partNo: '', mpn: '', description: '', qty: 1, unitPrice: 0,
            currency: 'USD', total: 0, remark: ''
        }]);
    };

    /** Add child item (level + 1) after the given item */
    const addChild = (parentId) => {
        const idx = items.findIndex(i => i.id === parentId);
        if (idx === -1) return;
        const parent = items[idx];
        const childLevel = (parent.level || 1) + 1;

        // Find insert position: after all descendants of parent
        let insertIdx = idx + 1;
        while (insertIdx < items.length && (items[insertIdx].level || 1) > (parent.level || 1)) {
            insertIdx++;
        }

        const newItem = {
            id: Date.now(), level: childLevel, altGroup: null,
            partNo: '', mpn: '', description: '', qty: 1, unitPrice: 0,
            currency: 'USD', total: 0, remark: ''
        };
        const newItems = [...items];
        newItems.splice(insertIdx, 0, newItem);
        setItems(newItems);
    };

    /** Add alternative item (same level, same altGroup) after the given item */
    const addAlternative = (itemId) => {
        const idx = items.findIndex(i => i.id === itemId);
        if (idx === -1) return;
        const source = items[idx];

        // Assign altGroup: use existing or create new
        const altGroup = source.altGroup || Date.now();

        const newItem = {
            id: Date.now() + 1, level: source.level || 1, altGroup,
            partNo: '', mpn: '', description: '', qty: 0, unitPrice: 0,
            currency: source.currency || 'USD', total: 0,
            remark: `Alt of ${source.partNo || '?'}`
        };

        // Ensure source also has altGroup
        const newItems = [...items];
        if (!source.altGroup) {
            newItems[idx] = { ...source, altGroup };
        }
        newItems.splice(idx + 1, 0, newItem);
        setItems(newItems);
    };

    const removeItem = (id) => {
        setItems(items.filter(item => item.id !== id));
    };

    // ─── Auto-lookup from Materials DB ───────────────
    const searchTimerRef = useRef(null);
    const handlePartNoChange = (id, value) => {
        updateItem(id, 'partNo', value);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        if (value.length >= 2) {
            searchTimerRef.current = setTimeout(async () => {
                const matches = await MaterialService.searchAutocomplete(value, 8);
                setSuggestions({ id, list: matches });
            }, 150);
        } else {
            setSuggestions({ id: null, list: [] });
        }
    };

    const consolidateItems = (currentItems) => {
        const getParentIdent = (idx, arr) => {
            const lvl = arr[idx].level || 1;
            if (lvl === 1) return 'ROOT';
            for (let i = idx - 1; i >= 0; i--) {
                if ((arr[i].level || 1) < lvl) {
                    return arr[i].id;
                }
            }
            return 'ROOT';
        };

        let consolidated = [];
        let hasMerged = false;
        let mergedPartNos = new Set();

        for (let i = 0; i < currentItems.length; i++) {
            const item = currentItems[i];
            if (!item.partNo || item.partNo.trim() === '') {
                consolidated.push(item);
                continue;
            }

            const parentId = getParentIdent(i, currentItems);

            const existingIdx = consolidated.findIndex((existing, eIdx) => {
                if (existing.partNo !== item.partNo) return false;
                if (existing.altGroup || item.altGroup) return false;
                const existingParentId = getParentIdent(eIdx, consolidated);
                return existingParentId === parentId;
            });

            if (existingIdx !== -1) {
                const existing = consolidated[existingIdx];
                const newQty = (Number(existing.qty) || 0) + (Number(item.qty) || 0);
                consolidated[existingIdx] = {
                    ...existing,
                    qty: newQty,
                    total: newQty * (Number(existing.unitPrice) || 0)
                };
                hasMerged = true;
                mergedPartNos.add(item.partNo);
            } else {
                consolidated.push(item);
            }
        }

        return { merged: hasMerged, result: consolidated, mergedParts: Array.from(mergedPartNos) };
    };

    const consolidateAndSetItems = (newItems) => {
        const { merged, result, mergedParts } = consolidateItems(newItems);
        if (merged) {
            setError(`合併了同層級重複的項目: ${mergedParts.join(', ')}`);
            setTimeout(() => setError(null), 5000);
        }
        setItems(result);
    };

    const selectSuggestion = (itemId, material) => {
        const newItems = items.map(item => {
            if (item.id === itemId) {
                const qty = Number(item.qty) || 1;
                const unitPrice = Number(material.currentPrice) || 0;
                return {
                    ...item,
                    partNo: material.atjPartNo || material.partNo, // Use ATJ PN as main part number
                    mpn: material.mpn || '',
                    description: material.description || '',
                    unitPrice: unitPrice,
                    currency: material.currency || 'USD',
                    total: qty * unitPrice,
                };
            }
            return item;
        });
        consolidateAndSetItems(newItems);
        setSuggestions({ id: null, list: [] });
    };

    const updateItem = (id, field, value) => {
        setItems(prev => {
            const newItems = prev.map(item => {
                if (item.id === id) {
                    const updatedItem = { ...item, [field]: value };
                    if (field === 'qty' || field === 'unitPrice') {
                        updatedItem.total = (Number(updatedItem.qty) || 0) * (Number(updatedItem.unitPrice) || 0);
                    }
                    return updatedItem;
                }
                return item;
            });

            // Alt group qty constraint: if changing qty in an alt group, enforce 1:1
            if (field === 'qty') {
                const target = newItems.find(i => i.id === id);
                if (target && target.altGroup) {
                    const newQty = Number(value) || 0;
                    // Find siblings in same altGroup
                    const siblings = newItems.filter(i => i.altGroup === target.altGroup && i.id !== id);
                    // If user set qty > 0, set all siblings to 0
                    if (newQty > 0) {
                        siblings.forEach(sib => {
                            const sibIdx = newItems.findIndex(i => i.id === sib.id);
                            newItems[sibIdx] = { ...sib, qty: 0, total: 0 };
                        });
                    }
                }
            }

            return newItems;
        });
    };

    const handleSyncPrices = async () => {
        try {
            const materials = await MaterialService.getAll() || [];
            const matMap = {};
            materials.forEach(m => {
                if (m.partNo) matMap[String(m.partNo).toLowerCase().trim()] = m;
                if (m.atjPartNo) matMap[String(m.atjPartNo).toLowerCase().trim()] = m;
            });

            let updatedCount = 0;
            const newItems = items.map(item => {
                const key = (item.partNo || '').toLowerCase().trim();
                const mat = matMap[key];
                if (mat && (Number(item.unitPrice) !== Number(mat.currentPrice) || item.currency !== mat.currency)) {
                    updatedCount++;
                    const qty = Number(item.qty) || 0;
                    const price = Number(mat.currentPrice) || 0;
                    return {
                        ...item,
                        unitPrice: price,
                        currency: mat.currency || 'USD',
                        total: qty * price
                    };
                }
                return item;
            });
            consolidateAndSetItems(newItems);
            setNotification(`Synced prices for ${updatedCount} items.`);
            setTimeout(() => setNotification(null), 3000);
        } catch (err) {
            console.error('Failed to sync prices:', err);
            setError(t('bom.syncFailed', {}, language));
        }
    };

    const handleRefreshTodayRate = async () => {
        if (refreshingRate) return;
        setRefreshingRate(true);
        try {
            const latest = await CurrencyService.fetchTodayUsdJpyRate();
            setExchangeRateSnapshot(latest);
            setNotification(`FX updated: 1 USD = ¥${Number(latest.rate).toFixed(2)} (${latest.key})`);
            setTimeout(() => setNotification(null), 3000);
        } catch (err) {
            console.error('Failed to refresh FX rate:', err);
            setError(`Failed to refresh FX rate: ${err?.message || 'Unknown error'}`);
        } finally {
            setRefreshingRate(false);
        }
    };

    // ─── Paste / File Upload ─────────────────────────
    const handlePaste = (e) => {
        const activeTag = document.activeElement?.tagName?.toLowerCase();
        const pasteData = e.clipboardData.getData('text');
        if (!pasteData) return;

        // Prevent double paste: if user focuses on a text input and pastes a single cell string, let the native input handle it
        if (activeTag === 'input' && !pasteData.includes('\t') && !pasteData.includes('\n')) {
            return;
        }

        e.preventDefault();
        const rows = pasteData.split(/\r?\n/).filter(row => row.trim() !== '');
        const newItems = rows.map((row, index) => {
            const cols = row.split('\t');
            const qty = Number(cols[2]) || 0;
            const unitPrice = Number(cols[3]) || 0;
            return {
                id: Date.now() + index, level: 1, altGroup: null,
                partNo: cols[0] || '', description: cols[1] || '',
                qty, unitPrice, currency: 'USD', total: qty * unitPrice, remark: ''
            };
        });
        if (newItems.length > 0) {
            consolidateAndSetItems([...items, ...newItems]);
            setNotification(`Pasted ${newItems.length} rows from clipboard`);
            setTimeout(() => setNotification(null), 3000);
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[firstSheetName];
                const jsonData = XLSX.utils.sheet_to_json(worksheet);
                const newItems = jsonData.map((row, index) => {
                    const findVal = (keys) => {
                        const key = Object.keys(row).find(k => keys.includes(k.toLowerCase().replace(/[\s\-_\/]/g, '')));
                        return key ? row[key] : null;
                    };
                    const partNo = findVal(['atjpn', 'atjpartno', 'atj料號', 'partnumber', 'partno', 'pn', '料號']) || '';
                    const mpn = findVal(['mpn', '廠商料號']) || '';
                    const description = findVal(['description', 'desc', '品名']) || '';
                    const qty = Number(findVal(['quantity', 'qty', '數量'])) || 0;
                    const unitPrice = Number(findVal(['unitprice', 'price', '單價'])) || 0;
                    const level = Number(findVal(['level', '階層'])) || 1;
                    const remark = findVal(['remark', '備註']) || '';
                    return { id: Date.now() + index, level, altGroup: null, partNo, mpn, description, qty, unitPrice, currency: 'USD', total: qty * unitPrice, remark };
                });
                if (newItems.length === 0) {
                    setError(t('bom.noValidDataInFile', {}, language));
                } else {
                    consolidateAndSetItems([...items, ...newItems]);
                    setNotification(`Imported ${newItems.length} items from Excel`);
                    setTimeout(() => setNotification(null), 3000);
                }
            } catch (err) {
                console.error('Error parsing Excel:', err);
                setError(t('bom.errorParsingExcel', {}, language));
            }
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    };

    // ─── Styles ──────────────────────────────────────
    const treeFont = { fontFamily: 'monospace', whiteSpace: 'pre', color: 'var(--text-muted)', userSelect: 'none' };
    const altBadge = { display: 'inline-block', fontSize: '0.6rem', padding: '0.1rem 0.35rem', background: 'rgba(245,158,11,0.12)', color: '#d97706', borderRadius: '3px', fontWeight: '700', marginLeft: '0.25rem' };
    const levelBadge = (lvl) => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', borderRadius: '50%', fontSize: '0.7rem', fontWeight: '700', background: lvl === 1 ? 'var(--accent-subtle)' : lvl === 2 ? 'rgba(139,92,246,0.1)' : 'rgba(34,197,94,0.1)', color: lvl === 1 ? 'var(--accent)' : lvl === 2 ? '#8b5cf6' : '#22c55e' });

    // ─── Render ──────────────────────────────────────
    return (
        <div className="glass-card animate-fade-in" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%' }} onPaste={handlePaste}>
            {/* Header Info */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', marginBottom: '2rem', padding: '1.5rem', background: 'var(--secondary)', borderRadius: 'var(--radius)', border: '1px solid var(--glass-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Tag size={18} color="var(--accent)" />
                    <div>
                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.rfqSerialNumber', {}, language)}</p>
                        <input value={rfqId} onChange={(e) => setRfqId(e.target.value)} readOnly={!canEdit}
                            style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '1.1rem', color: 'var(--text-primary)' }} />
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Plus size={18} color="var(--purple)" />
                    <div>
                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.bomPartNoTopLevel', {}, language)}</p>
                        <input value={bomPartNo} onChange={(e) => setBomPartNo(e.target.value)} readOnly={!canEdit} placeholder={t('bom.assemblyNamePlaceholder', {}, language)}
                            style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '1.1rem', color: 'var(--text-primary)' }} />
                        <input value={bomDescription} onChange={(e) => setBomDescription(e.target.value)} readOnly={!canEdit} placeholder={t('bom.bomDescPlaceholder', {}, language)}
                            style={{ display: 'block', background: 'transparent', border: 'none', padding: 0, fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem', width: '250px' }} />
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Layers size={18} color="var(--accent)" />
                    <div>
                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.bomVersion', {}, language)}</p>
                        <input value={version} onChange={(e) => setVersion(e.target.value)} readOnly={!canEdit}
                            style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '1.1rem', color: 'var(--text-primary)', width: '60px' }} />
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginLeft: 'auto' }}>
                    <Clock size={18} color="var(--text-muted)" />
                    <div>
                        <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.registrationTime', {}, language)}</p>
                        <p style={{ fontWeight: '500', fontSize: '0.95rem', color: 'var(--text-primary)' }}>{timestamp}</p>
                    </div>
                </div>
                {user?.permissions?.canViewPrices && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <DollarSign size={18} color="#f59e0b" />
                        <div>
                            <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.displayCurrency', {}, language)}</p>
                            <select value={displayCurrency} onChange={e => setDisplayCurrency(e.target.value)} style={{ background: 'transparent', border: 'none', padding: 0, fontWeight: '700', fontSize: '1.1rem', color: '#f59e0b', cursor: 'pointer' }}>
                                <option value="USD">USD ($)</option>
                                <option value="JPY">JPY (¥)</option>
                            </select>
                        </div>
                    </div>
                )}
            </div>

            {notification && (
                <div style={{ background: 'var(--success-bg)', border: '1px solid rgba(22, 163, 74, 0.15)', color: 'var(--success)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', fontWeight: '500', animation: 'fadeIn 0.3s ease forwards' }}>
                    <Save size={18} />
                    <span>{notification}</span>
                </div>
            )}

            {error && (
                <div style={{ background: 'var(--danger-bg)', border: '1px solid rgba(220, 38, 38, 0.12)', color: 'var(--danger)', padding: '0.85rem 1rem', borderRadius: 'var(--radius-sm)', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            {/* BOM Library Modal */}
            {showBomLibrary && (() => {
                const boms = libraryBoms.filter(b =>
                    (b.id || '').toLowerCase().includes(librarySearch.toLowerCase()) ||
                    (b.topPartNo || '').toLowerCase().includes(librarySearch.toLowerCase()) ||
                    (b.name || '').toLowerCase().includes(librarySearch.toLowerCase())
                );
                return (
                    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        onClick={() => setShowBomLibrary(false)}>
                        <div className="glass-card" style={{ padding: '1.5rem', width: '450px', maxHeight: '70vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }} onClick={e => e.stopPropagation()}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexShrink: 0 }}>
                                <h3 style={{ fontSize: '1rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <BookOpen size={18} color="var(--accent)" /> {t('bom.loadFromLibrary', {}, language)}
                                </h3>
                                <button onClick={() => setShowBomLibrary(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={18} /></button>
                            </div>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '1rem', flexShrink: 0 }}>{t('bom.loadBomDesc', {}, language)}</p>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--secondary)', padding: '0.5rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--glass-border)', marginBottom: '1rem', flexShrink: 0 }}>
                                <Search size={16} color="var(--text-muted)" />
                                <input type="text" placeholder={t('bom.searchBoms', {}, language)} value={librarySearch} onChange={e => setLibrarySearch(e.target.value)} style={{ background: 'transparent', border: 'none', outline: 'none', width: '100%', fontSize: '0.85rem' }} autoFocus />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', overflowY: 'auto', paddingRight: '0.2rem', minHeight: '120px', position: 'relative' }}>
                                {loadingLibrary && (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,255,255,0.6)', zIndex: 10 }}>
                                        <RefreshCw className="animate-spin" size={24} color="var(--accent)" style={{ marginBottom: '0.5rem' }} />
                                        <p style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-secondary)' }}>{t('bom.loadingBoms', {}, language)}</p>
                                    </div>
                                )}
                                {!loadingLibrary && boms.length === 0 && (
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textAlign: 'center', padding: '2rem' }}>{t('bom.noBomsYet', {}, language)}</p>
                                )}
                                {boms.map(bom => (
                                    <div key={bom.id} onClick={() => loadFromBomLibrary(bom)}
                                        style={{ padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'white', transition: 'all 0.15s' }}
                                        onMouseEnter={e => e.currentTarget.style.background = 'var(--accent-subtle)'}
                                        onMouseLeave={e => e.currentTarget.style.background = 'white'}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontWeight: '600', fontSize: '0.85rem' }}>{bom.topPartNo || bom.id}</span>
                                            <span style={{ fontSize: '0.6rem', padding: '0.1rem 0.3rem', background: 'var(--accent-subtle)', color: 'var(--accent)', borderRadius: '3px', fontWeight: '700' }}>{bom.version || 'V1'}</span>
                                        </div>
                                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{bom.name || 'Untitled'} · {(bom.items || []).length} items</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                );
            })()}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.15rem', fontWeight: '600' }}>
                    <FileText size={20} color="var(--accent)" />
                    {t('bom.itemsList', {}, language)}
                    <span style={{ fontSize: '0.8rem', fontWeight: '400', color: 'var(--text-muted)', marginLeft: '0.5rem' }}>{t('bom.pasteExcelTip', {}, language)}</span>
                </h2>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ position: 'relative' }}>
                        <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                        <input type="text" value={itemSearch} onChange={e => setItemSearch(e.target.value)} placeholder={t('bom.searchItems', {}, language)}
                            style={{ paddingLeft: '2rem', padding: '0.45rem 0.75rem 0.45rem 2rem', fontSize: '0.85rem', width: '160px', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', background: 'var(--secondary)' }} />
                    </div>
                    {canEdit && (
                        <button onClick={() => setShowBomLibrary(true)} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                            <BookOpen size={14} /> {t('bom.loadBomBtn', {}, language)}
                        </button>
                    )}
                    {canEdit && <input type="file" accept=".xlsx, .xls" onChange={handleFileUpload} style={{ display: 'none' }} ref={fileInputRef} />}
                    {canEdit && (
                        <button onClick={() => fileInputRef.current.click()} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                            <Upload size={14} /> {t('bom.uploadBtn', {}, language)}
                        </button>
                    )}
                    <button onClick={handleExportExcel} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                        <Download size={14} /> {t('bom.exportBtn', {}, language)}
                    </button>
                    {canEdit && user?.permissions?.canViewPrices && (
                        <button onClick={handleSyncPrices} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.3)' }} title={t('bom.syncLatestPrices', {}, language)}>
                            <RefreshCw size={14} /> {t('bom.syncPricesBtn', {}, language)}
                        </button>
                    )}
                    {canEdit && (
                        <button onClick={addItem} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                            <Plus size={14} /> {t('bom.addItem', {}, language)}
                        </button>
                    )}
                </div>
            </div>

            <div style={{ overflowX: 'auto', overflowY: 'auto', flex: 1, minHeight: 240 }}>
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left', tableLayout: 'auto' }}>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--primary)' }}>
                        <tr style={{ borderBottom: '2px solid var(--glass-border)', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                            <th style={{ padding: '0.8rem 0.5rem', width: '60px', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colLvl', {}, language)}</th>
                            <th style={{ padding: '0.8rem 0.5rem', minWidth: '180px', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colAtjPn', {}, language)}</th>
                            <th style={{ padding: '0.8rem 0.5rem', minWidth: '160px', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colMpn', {}, language)}</th>
                            <th style={{ padding: '0.8rem 0.5rem', minWidth: '220px', borderBottom: '2px solid var(--glass-border)' }}>{t('common.description', {}, language)}</th>
                            <th style={{ padding: '0.8rem 0.5rem', width: '80px', textAlign: 'right', borderBottom: '2px solid var(--glass-border)' }}>{t('common.qty', {}, language)}</th>
                            {user?.permissions?.canViewPrices && (
                                <>
                                    <th style={{ padding: '0.8rem 0.5rem', width: '85px', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colCcy', {}, language)}</th>
                                    <th style={{ padding: '0.8rem 0.5rem', width: '120px', textAlign: 'right', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colUnitPrice', {}, language)}</th>
                                    <th style={{ padding: '0.8rem 0.5rem', width: '110px', textAlign: 'right', borderBottom: '2px solid var(--glass-border)' }}>{t('bom.colTotal', { currency: displayCurrency }, language)}</th>
                                </>
                            )}
                            <th style={{ padding: '0.8rem 0.5rem', minWidth: '150px', borderBottom: '2px solid var(--glass-border)' }}>{t('common.remark', {}, language)}</th>
                            <th style={{ padding: '0.8rem 0.5rem', textAlign: 'center', width: '100px', borderBottom: '2px solid var(--glass-border)' }}>{t('common.actions', {}, language)}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(() => {
                            const searchLower = itemSearch.trim().toLowerCase();
                            const filteredItems = searchLower
                                ? items.filter(item =>
                                    (item.partNo || '').toLowerCase().includes(searchLower) ||
                                    (item.mpn || '').toLowerCase().includes(searchLower) ||
                                    (item.description || '').toLowerCase().includes(searchLower)
                                )
                                : items;
                            return filteredItems.map((item) => {
                                const treeText = getTreePrefix(item, items);
                                const alt = getAltLabel(item);
                                const level = item.level || 1;
                                const isAlt = !!item.altGroup;

                                return (
                                    <tr key={item.id} style={{ borderBottom: '1px solid var(--glass-border)', background: isAlt ? 'rgba(245,158,11,0.03)' : 'transparent' }}>
                                        {/* Level */}
                                        <td style={{ padding: '0.5rem 0.4rem', verticalAlign: 'top' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                                                <span style={treeFont}>{treeText}</span>
                                                <span style={levelBadge(level)}>{level}</span>
                                                {alt && <span style={altBadge}>{alt}</span>}
                                            </div>
                                        </td>
                                        {/* Part Number */}
                                        <td style={{ padding: '0.4rem 0.5rem', position: 'relative', verticalAlign: 'top' }}>
                                            <div style={{ position: 'relative' }}>
                                                <input type="text" value={item.partNo}
                                                    onChange={(e) => handlePartNoChange(item.id, e.target.value)}
                                                    onBlur={() => {
                                                        setTimeout(() => setSuggestions({ id: null, list: [] }), 200);
                                                        // Run consolidation on blur so typed duplicates merge correctly
                                                        setItems(prev => {
                                                            const { result } = consolidateItems(prev);
                                                            return result;
                                                        });
                                                    }}
                                                    readOnly={!canEdit}
                                                    style={{ width: '100%', padding: '0.4rem', fontSize: '0.85rem' }}
                                                    placeholder={canEdit ? t('bom.atjPnPlaceholder', {}, language) : ""} />
                                                {suggestions.id === item.id && suggestions.list.length > 0 && (
                                                    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'white', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius-sm)', boxShadow: 'var(--shadow-lg)', zIndex: 100, overflow: 'hidden', marginTop: '2px', maxHeight: '240px', overflowY: 'auto' }}>
                                                        {suggestions.list.map(m => (
                                                            <div key={m.partNo} onMouseDown={(e) => { e.preventDefault(); selectSuggestion(item.id, m); }}
                                                                style={{ padding: '0.5rem 0.65rem', cursor: 'pointer', borderBottom: '1px solid var(--glass-border)', fontSize: '0.8rem', transition: 'background 0.15s' }}
                                                                onMouseEnter={e => e.currentTarget.style.background = 'var(--accent-subtle)'}
                                                                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                                    <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{m.mpn || m.partNo}</span>
                                                                    <span style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                                                                        {user?.permissions?.canViewPrices && m.currentPrice > 0 && <span style={{ color: 'var(--accent)', fontWeight: '600', fontSize: '0.75rem' }}>{Number(m.currentPrice).toLocaleString('en-US', { minimumFractionDigits: m.currency === 'JPY' ? 0 : 2, maximumFractionDigits: m.currency === 'JPY' ? 0 : 2 })}</span>}
                                                                        {user?.permissions?.canViewPrices && <span style={{ fontSize: '0.6rem', padding: '0.05rem 0.3rem', background: 'var(--accent-subtle)', color: 'var(--accent)', borderRadius: '3px', fontWeight: '700' }}>{m.currency || 'USD'}</span>}
                                                                    </span>
                                                                </div>
                                                                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                                                                    {m.atjPartNo && <span style={{ marginRight: '0.4rem' }}>ATJ: {m.atjPartNo}</span>}
                                                                    <span>{m.description}</span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        {/* MPN */}
                                        <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                            <input type="text" value={item.mpn || ''} onChange={(e) => updateItem(item.id, 'mpn', e.target.value)} readOnly={!canEdit}
                                                style={{ width: '100%', padding: '0.4rem', fontSize: '0.85rem' }} placeholder={t('common.mpn', {}, language)} />
                                        </td>
                                        {/* Description */}
                                        <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                            <input type="text" value={item.description} onChange={(e) => updateItem(item.id, 'description', e.target.value)} readOnly={!canEdit}
                                                style={{ width: '100%', padding: '0.4rem', fontSize: '0.85rem' }} placeholder={t('common.description', {}, language)} />
                                        </td>
                                        {/* Qty */}
                                        <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                            <input type="text" value={item.qty ? Number(item.qty).toLocaleString('en-US') : ''} onChange={(e) => updateItem(item.id, 'qty', e.target.value.replace(/,/g, ''))} readOnly={!canEdit}
                                                style={{ width: '100%', padding: '0.4rem', fontSize: '0.85rem', textAlign: 'right', color: isAlt && Number(item.qty) === 0 ? 'var(--text-muted)' : 'inherit' }} />
                                        </td>
                                        {user?.permissions?.canViewPrices && (
                                            <>
                                                {/* Currency */}
                                                <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                                    <select value={item.currency || 'USD'} onChange={(e) => updateItem(item.id, 'currency', e.target.value)} disabled={!canEdit}
                                                        style={{ width: '100%', padding: '0.4rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)', borderRadius: '4px', fontSize: '0.8rem' }}>
                                                        <option value="USD">USD</option>
                                                        <option value="JPY">JPY</option>
                                                    </select>
                                                </td>
                                                {/* Unit Price */}
                                                <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', justifyContent: 'flex-end' }}>
                                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{CurrencyService.getSymbol(item.currency || 'USD')}</span>
                                                        <input type="text" value={item.unitPrice ? Number(item.unitPrice).toLocaleString('en-US', { minimumFractionDigits: item.currency === 'JPY' ? 0 : 2, maximumFractionDigits: item.currency === 'JPY' ? 0 : 2 }) : ''} onChange={(e) => updateItem(item.id, 'unitPrice', e.target.value.replace(/,/g, ''))} readOnly={!canEdit}
                                                            style={{ width: '100%', padding: '0.4rem', fontSize: '0.85rem', textAlign: 'right' }} />
                                                    </div>
                                                </td>
                                                {/* Total */}
                                                <td style={{ padding: '0.5rem', fontWeight: '600', textAlign: 'right', color: Number(item.qty) === 0 ? 'var(--text-muted)' : 'var(--accent)', fontSize: '0.85rem', verticalAlign: 'top' }}>
                                                    {Number(CurrencyService.convert(Number(item.total) || 0, item.currency || 'USD', displayCurrency, exchangeRate)).toLocaleString('en-US', { minimumFractionDigits: displayCurrency === 'JPY' ? 0 : 2, maximumFractionDigits: displayCurrency === 'JPY' ? 0 : 2 })}
                                                </td>
                                            </>
                                        )}
                                        {/* Remark */}
                                        <td style={{ padding: '0.4rem 0.5rem', verticalAlign: 'top' }}>
                                            <input type="text" value={item.remark || ''}
                                                onChange={(e) => updateItem(item.id, 'remark', e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && canEdit) {
                                                        e.preventDefault();
                                                        addItem();
                                                    }
                                                }}
                                                readOnly={!canEdit}
                                                style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} placeholder={t('common.remark', {}, language)} />
                                        </td>
                                        {/* Actions */}
                                        <td style={{ padding: '0.4rem 0.3rem', textAlign: 'center', verticalAlign: 'top' }}>
                                            {canEdit && (
                                                <div style={{ display: 'flex', gap: '0.2rem', justifyContent: 'center' }}>
                                                    <button onClick={() => addChild(item.id)} title={t('bom.addChild', {}, language)} style={{ background: 'rgba(139,92,246,0.1)', color: '#8b5cf6', padding: '0.3rem', borderRadius: '4px', border: 'none', cursor: 'pointer' }}>
                                                        <CornerDownRight size={14} />
                                                    </button>
                                                    <button onClick={() => addAlternative(item.id)} title={t('bom.addAlternative', {}, language)} style={{ background: 'rgba(245,158,11,0.1)', color: '#d97706', padding: '0.3rem', borderRadius: '4px', border: 'none', cursor: 'pointer' }}>
                                                        <Copy size={14} />
                                                    </button>
                                                    <button onClick={() => removeItem(item.id)} title={t('common.delete', {}, language)} style={{ background: 'var(--danger-bg)', color: 'var(--danger)', padding: '0.3rem', borderRadius: '4px', border: 'none', cursor: 'pointer' }}>
                                                        <Trash2 size={14} />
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
                {canEdit && (
                    <button onClick={addItem}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1rem', background: 'transparent', border: '1px dashed var(--accent)', borderRadius: 'var(--radius-sm)', color: 'var(--accent)', cursor: 'pointer', margin: '1rem', width: 'fit-content', fontWeight: '600', fontSize: '0.85rem' }}>
                        <Plus size={16} /> {t('bom.addItem', {}, language)}
                    </button>
                )}
            </div>

            <div style={{ marginTop: '2rem', paddingTop: '1.5rem', borderTop: '2px solid var(--glass-border)', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '2rem' }}>
                {user?.permissions?.canViewPrices && (
                    <div style={{ textAlign: 'right' }}>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '500' }}>{t('bom.grandTotal', { currency: displayCurrency }, language)}</p>
                        <p style={{ fontSize: '1.75rem', fontWeight: '700', color: 'var(--accent)' }}>{CurrencyService.formatPrice(grandTotal, displayCurrency)}</p>
                        <button
                            type="button"
                            onClick={handleRefreshTodayRate}
                            disabled={refreshingRate}
                            style={{
                                marginTop: '0.15rem',
                                border: 'none',
                                background: 'transparent',
                                padding: 0,
                                fontSize: '0.8rem',
                                color: 'var(--text-secondary)',
                                cursor: refreshingRate ? 'wait' : 'pointer'
                            }}
                            title={t('bom.refreshRateTooltip', {}, language)}
                        >
                            {refreshingRate ? '...' : t('bom.rateSnapshot', { rate: Number(exchangeRate).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }, language)}
                            {exchangeRateSnapshot?.key ? ` (${exchangeRateSnapshot.key})` : ''}
                        </button>
                    </div>
                )}
                <div style={{ display: 'flex', gap: '1rem' }}>
                    {onCancel && (
                        <button onClick={onCancel} className="btn-secondary" style={{ padding: '0.7rem 1.5rem' }}>
                            {t('common.cancel', {}, language)}
                        </button>
                    )}
                    {canEdit && (
                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="btn-primary"
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.5rem',
                                padding: '0.7rem 1.5rem',
                                opacity: isSaving ? 0.7 : 1,
                                cursor: isSaving ? 'wait' : 'pointer'
                            }}
                        >
                            <Save size={18} />
                            {isSaving
                                ? t('bom.savingQuotation', {}, language)
                                : (initialData ? t('bom.updateQuotation', {}, language) : t('bom.saveQuotation', {}, language))}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
