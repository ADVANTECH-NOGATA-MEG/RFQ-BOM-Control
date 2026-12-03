import { useState, useEffect, useRef, useCallback, Fragment } from 'react';
import { MaterialService } from '../services/MaterialService';
import { AuditService } from '../services/AuditService';
import { RoleService } from '../services/RoleService';
import { TaskService } from '../services/TaskService';
import { CurrencyService } from '../services/CurrencyService';
import { analyzeHeaders, applySuggestions } from '../services/ColumnMapper';
import ColumnMappingPreview from '../components/ColumnMappingPreview';
import MergeConflictModal from '../components/MergeConflictModal';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import * as XLSX from 'xlsx';
import { Database, Plus, Edit3, Trash2, Upload, Search, AlertCircle, ChevronDown, ChevronUp, X, TrendingUp, TrendingDown, Clock, Clipboard, FileSpreadsheet, Download, CheckSquare, ChevronLeft, ChevronRight, Loader, DollarSign, Check, RefreshCw } from 'lucide-react';

const PAGE_SIZE = 50;

export default function Materials() {
    const { user } = useAuth();
    const { language } = useLanguage();
    const [materials, setMaterials] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [totalPages, setTotalPages] = useState(1);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const [sortBy, setSortBy] = useState('date-desc');
    const [loading, setLoading] = useState(false);
    const currentRate = CurrencyService.getCurrentRate().rate;
    // Inline editing state: { partNo, field, value }
    const [inlineEdit, setInlineEdit] = useState(null);

    const [showModal, setShowModal] = useState(false);
    const [editingMaterial, setEditingMaterial] = useState(null);
    const [form, setForm] = useState({ partNo: '', mpn: '', atjPartNo: '', productAtj: '', parentAtj: '', description: '', currentPrice: '', currency: 'JPY', unit: 'pcs', category: 'General', vendor: '', specs: '', level: '' });
    const [error, setError] = useState('');
    const [notification, setNotification] = useState('');
    const perms = user?.permissions || {};
    const [showDeleteModal, setShowDeleteModal] = useState(null);
    const [expandedRow, setExpandedRow] = useState(null);
    const [showPasteModal, setShowPasteModal] = useState(false);
    const [showClearModal, setShowClearModal] = useState(false);
    const [pasteContent, setPasteContent] = useState('');
    const [importPreview, setImportPreview] = useState(null);
    const [importProgress, setImportProgress] = useState(null); // { processed, total }
    const [activeImportId, setActiveImportId] = useState(null);
    const [selectedRows, setSelectedRows] = useState(new Set());
    const [columnMappingState, setColumnMappingState] = useState(null); // ColumnMapper preview state
    const [mergePreview, setMergePreview] = useState(null); // { toAdd, toUpdate, conflicts, pendingItems, source }
    const fileInputRef = useRef(null);
    const searchTimerRef = useRef(null);
    const sentinelRef = useRef(null);
    const importRunningRef = useRef(false);
    const importIdRef = useRef(null);
    const importWatchdogRef = useRef(null);
    const importLastProgressRef = useRef(0);
    const stickyHeaderRef = useRef(null);
    const [stickyHeaderHeight, setStickyHeaderHeight] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const hasMore = currentPage < totalPages;

    // Measure sticky header height for thead offset
    useEffect(() => {
        const el = stickyHeaderRef.current;
        if (!el) return;
        const ro = new ResizeObserver(entries => {
            setStickyHeaderHeight(entries[0].borderBoxSize?.[0]?.blockSize ?? entries[0].contentRect.height);
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    useEffect(() => {
        return () => {
            if (importWatchdogRef.current) {
                clearInterval(importWatchdogRef.current);
                importWatchdogRef.current = null;
            }
        };
    }, []);

    // ─── Data loading (infinite scroll mode) ────────────
    const loadData = useCallback(async (page = 1, search = '', sort = 'date-desc', append = false) => {
        if (append) setLoadingMore(true); else setLoading(true);
        try {
            const result = search
                ? await MaterialService.search(search, page, PAGE_SIZE, sort)
                : await MaterialService.getPage(page, PAGE_SIZE, sort);

            setMaterials(prev => append ? [...prev, ...result.items] : result.items);
            setTotalCount(result.total);
            setTotalPages(result.totalPages);
            setCurrentPage(result.page);
        } catch (err) {
            console.error('Failed to load materials:', err);
        }
        if (append) setLoadingMore(false); else setLoading(false);
    }, []);

    useEffect(() => {
        loadData(1, searchTerm, sortBy);
    }, [sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

    // IntersectionObserver for infinite scroll
    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (!sentinel) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting && !loading && !loadingMore && currentPage < totalPages) {
                    loadData(currentPage + 1, searchTerm, sortBy, true);
                }
            },
            { rootMargin: '200px' }
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [currentPage, totalPages, loading, loadingMore, searchTerm, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

    // Debounced search (resets to page 1)
    const handleSearchChange = (value) => {
        setSearchTerm(value);
        setSelectedRows(new Set());
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(() => {
            loadData(1, value, sortBy);
        }, 300);
    };

    // --- Export to Excel ---
    const handleExport = async () => {
        let rowsToExport;
        if (selectedRows.size > 0) {
            rowsToExport = materials.filter(m => selectedRows.has(m.partNo));
        } else {
            // Export ALL matching (not just current page)
            rowsToExport = searchTerm
                ? (await MaterialService.search(searchTerm, 1, 999999, sortBy)).items
                : await MaterialService.getAll();
        }

        if (rowsToExport.length === 0) {
            setNotification(t('materials.noDataToExport', {}, language));
            return;
        }

        const wb = XLSX.utils.book_new();
        const exportData = rowsToExport.map(item => ({
            'MPN': item.mpn,
            'ATJ PN': item.atjPartNo || item.partNo,
            'Description': item.description,
            'Price': item.currentPrice,
            'Currency': item.currency || 'JPY',
            'Vendor': item.vendor,
            'Vendor Code': item.vendorCode || '',
            'Category': item.category,
            'Unit': item.unit,
            'Updated': new Date(item.updatedAt || item.createdAt || Date.now()).toLocaleDateString()
        }));

        const ws = XLSX.utils.json_to_sheet(exportData);
        XLSX.utils.book_append_sheet(wb, ws, 'Materials');
        const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const blob = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const fileName = `Materials_Export_${new Date().toISOString().split('T')[0]}.xlsx`;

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

        AuditService.logAction(user.name, 'EXPORT_MATERIALS', `${rowsToExport.length} rows exported`, '');
    };

    const emptyForm = () => ({ partNo: '', mpn: '', atjPartNo: '', productAtj: '', parentAtj: '', description: '', currentPrice: '', currency: 'JPY', unit: 'pcs', category: 'General', vendor: '', vendorCode: '', specs: '', level: '' });

    const openAdd = () => {
        setEditingMaterial(null);
        setForm(emptyForm());
        setError('');
        setShowModal(true);
    };

    const openEdit = (m) => {
        setEditingMaterial(m);
        setForm({
            partNo: m.partNo || '', mpn: m.mpn || '', atjPartNo: m.atjPartNo || '',
            productAtj: m.productAtj || '', parentAtj: m.parentAtj || '',
            description: m.description || '', currentPrice: m.currentPrice || '',
            currency: m.currency || 'USD',
            unit: m.unit || 'pcs', category: m.category || 'General',
            vendor: m.vendor || '', vendorCode: m.vendorCode || '', specs: m.specs || '', level: m.level || ''
        });
        setError('');
        setShowModal(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.partNo && !form.mpn && !form.atjPartNo) { setError(t('materials.identifierRequired', {}, language)); return; }

        const effectivePartNo = form.partNo || form.mpn || form.atjPartNo;

        if (!editingMaterial) {
            const exists = await MaterialService.findSmart(form.mpn, form.atjPartNo) || await MaterialService.getMaterial(effectivePartNo);
            if (exists) { setError(t('materials.materialExists', {}, language)); return; }
        }

        const priceChanged = editingMaterial && Number(editingMaterial.currentPrice) !== Number(form.currentPrice);
        await MaterialService.saveMaterial({
            partNo: effectivePartNo,
            mpn: form.mpn,
            atjPartNo: form.atjPartNo,
            currency: form.currency,
            productAtj: form.productAtj,
            parentAtj: form.parentAtj,
            description: form.description,
            currentPrice: Number(form.currentPrice) || 0,
            unit: form.unit,
            category: form.category,
            vendor: form.vendor,
            vendorCode: form.vendorCode,
            specs: form.specs,
            level: form.level,
        }, user.name);

        if (priceChanged) {
            AuditService.logAction(user.name, 'UPDATE_PRICE', effectivePartNo, `Price: $${editingMaterial.currentPrice} → $${form.currentPrice} `);
        }
        AuditService.logAction(user.name, 'SAVE_MATERIAL', effectivePartNo, editingMaterial ? 'Updated material' : 'Created material');

        await loadData(currentPage, searchTerm, sortBy);
        setShowModal(false);
        setNotification(editingMaterial ? t('materials.materialUpdated', { partNo: effectivePartNo }, language) : t('materials.materialAdded', { partNo: effectivePartNo }, language));
        setTimeout(() => setNotification(''), 3000);
    };

    const confirmDelete = async () => {
        if (showDeleteModal) {
            await MaterialService.deleteMaterial(showDeleteModal.partNo);
            AuditService.logAction(user.name, 'DELETE_MATERIAL', showDeleteModal.partNo, `Deleted: ${showDeleteModal.description} `);
            await loadData(currentPage, searchTerm, sortBy);
            setShowDeleteModal(null);
            setNotification(t('materials.materialDeleted', { partNo: showDeleteModal.partNo }, language));
            setTimeout(() => setNotification(''), 3000);
        }
    };

    const handleClearDatabase = () => setShowClearModal(true);

    const executeClearDatabase = async () => {
        try {
            setLoading(true);
            setShowClearModal(false);
            await MaterialService.clearAll();
            AuditService.logAction(user.name, 'CLEAR_DATABASE', 'All Materials', 'Deleted all materials in the database');
            setMaterials([]);
            setTotalCount(0);
            setTotalPages(1);
            setCurrentPage(1);
            setNotification(t('materials.databaseCleared', {}, language));
            setTimeout(() => setNotification(''), 4000);
        } catch (err) {
            console.error("Failed to clear database:", err);
            setError(t('materials.failedToClearDatabase', { message: err.message }, language));
        } finally {
            setLoading(false);
        }
    };

    // --- Column header mapping using ColumnMapper ---
    const mapWithFinalMapping = (row, headers, mapping) => {
        const result = {};
        for (const [fieldKey, headerIdx] of Object.entries(mapping)) {
            const headerName = headers[headerIdx];
            result[fieldKey] = row[headerName] ?? '';
        }
        // Ensure partNo fallback
        if (!result.partNo) result.partNo = result.atjPartNo || result.mpn || '';
        // Numeric conversion for price
        result.currentPrice = Number(result.currentPrice) || 0;
        // Defaults
        result.currency = result.currency || 'JPY';
        result.unit = result.unit || 'pcs';
        result.category = result.category || 'General';
        return result;
    };

    // --- Excel Upload (Standard Materials List) ---
    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = new Uint8Array(event.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const firstSheetName = workbook.SheetNames[0];
                const sheet = workbook.Sheets[firstSheetName];
                const json = XLSX.utils.sheet_to_json(sheet);
                if (json.length === 0) { setError(t('materials.noDataInUpload', {}, language)); return; }

                const rawHeaders = Object.keys(json[0]);
                const analysis = analyzeHeaders(rawHeaders, 'material');

                if (analysis.suggestions.length > 0 || analysis.unmapped.length > 0) {
                    // Show Column Mapping Preview for user review
                    setColumnMappingState({
                        headers: rawHeaders, ...analysis,
                        rawJson: json, fileName: file.name,
                        rowCount: json.length
                    });
                } else {
                    // All columns auto-mapped perfectly — go straight to import preview
                    const items = json.map(row => mapWithFinalMapping(row, rawHeaders, analysis.mapping))
                        .filter(m => m.partNo !== '' || m.mpn !== '' || m.atjPartNo !== '');

                    if (items.length === 0) {
                        setError(t('materials.noValidMaterialsUpload', {}, language));
                        return;
                    }
                    setImportPreview({ fileName: file.name, count: items.length, items });
                }
            } catch (err) {
                console.error('Error parsing file:', err);
                setError(t('materials.errorParsingExcel', { message: err.message }, language));
            }
        };
        reader.readAsArrayBuffer(file);
        e.target.value = '';
    };

    // Callback when user confirms column mapping in the ColumnMappingPreview modal
    const handleMappingConfirm = (finalMapping) => {
        const state = columnMappingState;
        if (!state) return;

        const items = state.rawJson.map(row => mapWithFinalMapping(row, state.headers, finalMapping))
            .filter(m => m.partNo !== '' || m.mpn !== '' || m.atjPartNo !== '');

        if (items.length === 0) {
            setError(t('materials.noValidAfterMapping', {}, language));
            setColumnMappingState(null);
            return;
        }

        setImportPreview({ fileName: state.fileName, count: items.length, items });
        setColumnMappingState(null);
    };

    // --- Format Error helper ---
    const formatImportErrors = (result, type) => {
        if (!result.errors || result.errors.length === 0) return null;
        const grouped = result.errors.reduce((acc, curr) => {
            const parts = curr.split(': ');
            if (parts.length >= 2) {
                const rowNo = parts[0].replace('Row ', '');
                const msg = parts.slice(1).join(': ');
                if (!acc[msg]) acc[msg] = [];
                acc[msg].push(rowNo);
            }
            return acc;
        }, {});
        const issues = Object.entries(grouped).map(([msg, rows]) => {
            const rowStr = rows.length > 8 ? `${rows.slice(0, 8).join(', ')} ... and ${rows.length - 8} more` : rows.join(', ');
            return `• ${msg} (Rows: ${rowStr})`;
        }).join('\n');
        return `${type} Import completed with issues.\nAdded: ${result.added} | Updated: ${result.updated} | Skipped: ${result.skipped}\n\nIssues:\n${issues}`;
    };

    const clearImportWatchdog = () => {
        if (importWatchdogRef.current) {
            clearInterval(importWatchdogRef.current);
            importWatchdogRef.current = null;
        }
    };

    const startImportWatchdog = (importId) => {
        clearImportWatchdog();
        importLastProgressRef.current = Date.now();
        importWatchdogRef.current = setInterval(() => {
            if (importIdRef.current !== importId) return;
            const idleMs = Date.now() - importLastProgressRef.current;
            if (idleMs > 20000) {
                clearImportWatchdog();
                importRunningRef.current = false;
                importIdRef.current = null;
                setActiveImportId(null);
                setImportProgress(null);
                setError(t('materials.importStuck', {}, language));
            }
        }, 1000);
    };

    // Confirm Material import (with progress)
    const confirmImport = async () => {
        if (!importPreview || importRunningRef.current) return;
        importRunningRef.current = true;
        const importId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        importIdRef.current = importId;
        setActiveImportId(importId);

        const snapshotItems = [...importPreview.items];
        const snapshotCount = snapshotItems.length;
        const snapshotFileName = importPreview.fileName;
        setImportProgress({ processed: 0, total: snapshotCount, added: 0, updated: 0, skipped: 0 });
        startImportWatchdog(importId);

        try {
            // Check for conflicts before importing
            const preview = await MaterialService.previewMerge(snapshotItems);
            if (preview.conflicts.length > 0) {
                // Pause import, show conflict modal
                importRunningRef.current = false;
                importIdRef.current = null;
                setActiveImportId(null);
                setImportProgress(null);
                clearImportWatchdog();
                setMergePreview({ ...preview, pendingItems: snapshotItems, source: 'file' });
                setImportPreview(null);
                return;
            }
            const result = await MaterialService.importMaterials(
                snapshotItems,
                user.name,
                (progress) => {
                    if (importIdRef.current !== importId) return;
                    importLastProgressRef.current = Date.now();
                    setImportProgress(progress);
                }
            );

            if (importIdRef.current !== importId) return;

            let logMsg = `${snapshotCount} rows → Added: ${result.added}, Updated: ${result.updated}, Skipped: ${result.skipped}`;
            AuditService.logAction(user.name, 'IMPORT_MATERIALS', snapshotFileName, logMsg);

            await loadData(1, searchTerm, sortBy);

            // Consistency guard: local-first import should surface records immediately.
            const finalCount = await MaterialService.getCount();
            if (finalCount <= 0 && snapshotCount > 0) {
                throw new Error('Import completed but no records are visible. Please retry.');
            }

            if (result.errors && result.errors.length > 0) {
                setError(formatImportErrors(result, 'Material'));
                setImportProgress(null);
            } else {
                setImportPreview(null);
                setImportProgress(null);
                const syncNote = result.syncWarnings?.length > 0 ? t('materials.syncWarningSuffix', {}, language) : '';
                setNotification(t('materials.importComplete', { added: result.added, updated: result.updated, skipped: result.skipped, syncNote }, language));
                setTimeout(() => setNotification(''), 7000);
            }
        } catch (err) {
            console.error('Import failed:', err);
            setError(t('materials.importFailed', { message: err.message }, language));
            setImportProgress(null);
        } finally {
            if (importIdRef.current === importId) {
                importRunningRef.current = false;
                importIdRef.current = null;
                setActiveImportId(null);
                clearImportWatchdog();
            }
        }
    };

    const handleMergeConfirm = async (resolvedItems) => {
        const source = mergePreview?.source;
        const fileName = importPreview?.fileName || 'Clipboard';
        setMergePreview(null);
        setImportProgress({ processed: 0, total: resolvedItems.length, added: 0, updated: 0, skipped: 0 });
        try {
            const result = await MaterialService.importMaterials(resolvedItems, user.name, (progress) => setImportProgress(progress));
            AuditService.logAction(user.name, 'IMPORT_MATERIALS_MERGED', fileName, `Merged: Added ${result.added}, Updated ${result.updated}`);
            await loadData(1, searchTerm, sortBy);
            setImportProgress(null);
            setNotification(t('materials.importComplete', { added: result.added, updated: result.updated, skipped: result.skipped, syncNote: '' }, language));
            setTimeout(() => setNotification(''), 7000);
        } catch (err) {
            setImportProgress(null);
            setError(`Import failed: ${err.message}`);
        }
    };

    // --- Paste from Excel ---
    const handlePasteImport = async () => {
        if (!pasteContent.trim()) return;

        // Use ColumnMapper-enhanced parsePastedData for consistent header matching
        const lines = pasteContent.trim().split('\n');
        if (lines.length < 2) { setError(t('materials.noValidPasteData', {}, language)); return; }

        const rawHeaders = lines[0].split('\t').map(h => h.trim());
        const analysis = analyzeHeaders(rawHeaders, 'material');
        // Auto-accept all suggestions for paste (simpler flow)
        const finalMapping = { ...analysis.mapping };
        analysis.suggestions.forEach(s => { finalMapping[s.suggestedField] = s.headerIndex; });

        const items = [];
        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split('\t');
            if (cols.length < 2) continue;
            const gv = (key) => finalMapping[key] !== undefined ? (cols[finalMapping[key]] || '').trim() : '';
            const partNo = gv('partNo') || gv('atjPartNo') || gv('mpn');
            if (!partNo) continue;
            items.push({
                mpn: gv('mpn'),
                atjPartNo: gv('atjPartNo'),
                productAtj: gv('productAtj'),
                parentAtj: gv('parentAtj'),
                description: gv('description'),
                partNo,
                currentPrice: Number(gv('currentPrice')) || 0,
                currency: gv('currency') || 'JPY',
                unit: gv('unit') || 'pcs',
                category: gv('category') || 'General',
                vendor: gv('vendor'),
                vendorCode: gv('vendorCode'),
                specs: gv('specs'),
                level: gv('level'),
            });
        }

        if (items.length === 0) {
            setError(t('materials.noValidPasteData', {}, language));
            return;
        }

        setImportProgress({ processed: 0, total: items.length });

        try {
            // Check for conflicts before importing
            const preview = await MaterialService.previewMerge(items);
            if (preview.conflicts.length > 0) {
                setImportProgress(null);
                setMergePreview({ ...preview, pendingItems: items, source: 'paste' });
                setShowPasteModal(false);
                return;
            }
            const result = await MaterialService.importMaterials(items, user.name, (progress) => setImportProgress(progress));
            AuditService.logAction(user.name, 'PASTE_IMPORT', 'Clipboard', `Added: ${result.added}, Updated: ${result.updated}, Skipped: ${result.skipped} `);

            await loadData(1, searchTerm, sortBy);
            setShowPasteModal(false);
            setPasteContent('');
            setImportProgress(null);

            if (result.errors && result.errors.length > 0) {
                setError(formatImportErrors(result, 'Paste'));
            } else {
                const syncNote = result.syncWarnings?.length > 0 ? t('materials.syncWarningSuffix', {}, language) : '';
                setNotification(t('materials.pasteImportComplete', { added: result.added, updated: result.updated, skipped: result.skipped, syncNote }, language));
                setTimeout(() => setNotification(''), 7000);
            }
        } catch (err) {
            console.error('Paste Import failed:', err);
            setError(t('materials.pasteImportFailed', { message: err.message }, language));
            setShowPasteModal(false);
            setImportProgress(null);
        }
    };

    // --- Selection ---
    const toggleSelect = (partNo) => {
        setSelectedRows(prev => {
            const next = new Set(prev);
            if (next.has(partNo)) next.delete(partNo);
            else next.add(partNo);
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedRows.size === materials.length) {
            setSelectedRows(new Set());
        } else {
            setSelectedRows(new Set(materials.map(m => m.partNo)));
        }
    };

    const handleBackgroundReport = () => {
        if (!user?.email) {
            setError(t('materials.emailRequiredForReport', {}, language));
            setTimeout(() => setError(''), 5000);
            return;
        }

        const taskName = `Detailed Materials Report(${new Date().toLocaleDateString()})`;
        const taskDesc = `Generating comprehensive datasheet for ${totalCount} items.`;

        setNotification(t('materials.reportRequested', { email: user.email }, language));
        setTimeout(() => setNotification(''), 6000);

        TaskService.runBackgroundTask(taskName, taskDesc, user.email, (task) => {
            alert(`[Background Task Complete] Your report "${task.name}" has been generated and sent to ${task.userEmail}.`);
        });
    };

    const handleBatchDelete = async () => {
        if (selectedRows.size === 0) return;
        const partNos = Array.from(selectedRows);
        // Log each one
        for (const partNo of partNos) {
            const m = await MaterialService.getMaterial(partNo);
            if (m) {
                AuditService.logAction(user.name, 'DELETE_MATERIAL', partNo, `Batch deleted: ${m.description} `);
            }
        }
        await MaterialService.deleteBatch(partNos);
        await loadData(currentPage, searchTerm, sortBy);
        setNotification(t('materials.deletedSelected', { count: selectedRows.size }, language));
        setSelectedRows(new Set());
        setTimeout(() => setNotification(''), 3000);
    };

    // ─── Inline Edit Handlers ────────────────────────
    const startInlineEdit = (m, field) => {
        if (!perms.canEditMaterials) return;
        const val = field === 'currentPrice' ? (m[field] || 0) : (m[field] || '');
        setInlineEdit({ partNo: m.partNo, field, value: String(val), original: m });
    };

    const saveInlineEdit = async () => {
        if (!inlineEdit) return;
        const { partNo, field, value, original } = inlineEdit;
        const updated = { ...original, [field]: field === 'currentPrice' ? Number(value) || 0 : value };
        // If changing partNo field, use original partNo for lookup
        updated.partNo = original.partNo;
        if (field === 'currentPrice' && Number(value) !== Number(original.currentPrice)) {
            AuditService.logAction(user.name, 'UPDATE_PRICE', partNo, `Price: ${original.currentPrice} → ${value}`);
        }
        await MaterialService.saveMaterial(updated, user.name);
        AuditService.logAction(user.name, 'INLINE_EDIT', partNo, `${field}: ${original[field]} → ${value}`);
        setInlineEdit(null);
        await loadData(currentPage, searchTerm, sortBy);
    };

    const cancelInlineEdit = () => setInlineEdit(null);

    const handleInlineKeyDown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveInlineEdit(); }
        if (e.key === 'Escape') cancelInlineEdit();
    };

    // Render an inline-editable cell
    const EditableCell = ({ material, field, style = {}, children }) => {
        const isEditing = inlineEdit?.partNo === material.partNo && inlineEdit?.field === field;
        if (isEditing) {
            return (
                <td style={{ padding: '0.4rem 0.5rem', ...style }} onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        {field === 'currency' ? (
                            <select
                                value={inlineEdit.value}
                                onChange={e => setInlineEdit({ ...inlineEdit, value: e.target.value })}
                                onKeyDown={handleInlineKeyDown}
                                onBlur={() => {
                                    // Small delay to allow button onClick to fire first
                                    setTimeout(() => {
                                        if (inlineEdit) saveInlineEdit();
                                    }, 200);
                                }}
                                autoFocus
                                style={{ padding: '0.3rem', fontSize: '0.85rem', border: '2px solid var(--accent)', borderRadius: '4px', background: 'white', outline: 'none', width: '70px', height: '28px' }}
                            >
                                <option value="USD">USD</option>
                                <option value="JPY">JPY</option>
                            </select>
                        ) : (
                            <input
                                type={field === 'currentPrice' ? 'number' : 'text'}
                                step={field === 'currentPrice' ? '0.01' : undefined}
                                value={inlineEdit.value}
                                onChange={e => setInlineEdit({ ...inlineEdit, value: e.target.value })}
                                onKeyDown={handleInlineKeyDown}
                                onBlur={() => {
                                    // Small delay to allow button onClick to fire first
                                    setTimeout(() => {
                                        if (inlineEdit) saveInlineEdit();
                                    }, 200);
                                }}
                                autoFocus
                                style={{ padding: '0.3rem 0.4rem', fontSize: '0.85rem', border: '2px solid var(--accent)', borderRadius: '4px', width: '100%', outline: 'none', background: 'white', height: '28px' }}
                            />
                        )}
                        <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); saveInlineEdit(); }}
                            style={{ background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '4px', padding: '0.2rem', cursor: 'pointer', flexShrink: 0, display: 'flex' }}
                        >
                            <Check size={12} />
                        </button>
                        <button
                            onMouseDown={e => e.preventDefault()}
                            onClick={(e) => { e.stopPropagation(); cancelInlineEdit(); }}
                            style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', border: 'none', borderRadius: '4px', padding: '0.2rem', cursor: 'pointer', flexShrink: 0, display: 'flex' }}
                        >
                            <X size={12} />
                        </button>
                    </div>
                </td>
            );
        }
        return (
            <td
                style={{ padding: '1rem', cursor: perms.canEditMaterials ? 'pointer' : 'default', ...style }}
                onClick={e => { e.stopPropagation(); startInlineEdit(material, field); }}
                title={perms.canEditMaterials ? t('materials.clickToEdit', {}, language) : ''}
            >
                {children}
            </td>
        );
    };

    const labelStyle = { fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' };
    const modalOverlay = { position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999999 };

    return (
        <div className="animate-fade-in" style={{ position: 'relative' }}>
            {/* Import Progress Overlay */}
            {importProgress && (
                <div style={modalOverlay}>
                    <div className="glass-card" style={{ padding: '2.5rem', maxWidth: '420px', width: '90%', textAlign: 'center' }}>
                        <Loader size={40} color="var(--accent)" style={{ marginBottom: '1.5rem', animation: 'spin 1s linear infinite' }} />
                        <h3 style={{ marginBottom: '0.5rem' }}>{t('materials.importingMaterials', {}, language)}</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
                            {t('materials.progress', { count: importProgress.processed.toLocaleString(), total: importProgress.total.toLocaleString() }, language)}
                        </p>
                        <div style={{ background: 'var(--secondary)', borderRadius: '100px', height: '8px', overflow: 'hidden' }}>
                            <div style={{
                                width: `${Math.round((importProgress.processed / importProgress.total) * 100)}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, var(--accent), var(--accent-light))',
                                borderRadius: '100px',
                                transition: 'width 0.3s ease',
                            }} />
                        </div>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.75rem' }}>
                            {Math.round((importProgress.processed / importProgress.total) * 100)}%
                        </p>
                    </div>
                </div>
            )}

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

            {/* Delete Confirmation */}
            {showDeleteModal && (
                <div style={modalOverlay} onClick={() => setShowDeleteModal(null)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '420px', width: '90%', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <AlertCircle size={48} color="#ef4444" style={{ marginBottom: '1rem' }} />
                        <h3 style={{ marginBottom: '0.5rem' }}>{t('materials.deleteMaterialTitle', {}, language)}</h3>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>{t('materials.deleteMaterialConfirm', { partNo: showDeleteModal.partNo }, language)}</p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button onClick={() => setShowDeleteModal(null)} className="btn-secondary" style={{ padding: '0.6rem 1.5rem' }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={confirmDelete} style={{ padding: '0.6rem 1.5rem', background: '#ef4444', color: 'white', borderRadius: 'var(--radius)', fontWeight: '600', border: 'none', cursor: 'pointer' }}>{t('common.delete', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Clear Database Confirmation */}
            {showClearModal && (
                <div style={modalOverlay} onClick={() => setShowClearModal(false)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '400px', width: '90%', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <div style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', width: '60px', height: '60px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                            <AlertCircle size={32} />
                        </div>
                        <h2 style={{ marginBottom: '1rem' }}>{t('materials.clearDatabaseTitle', {}, language)}</h2>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem', fontSize: '0.9rem' }}>
                            {t('materials.clearDatabaseWarning', {}, language)}
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button onClick={() => setShowClearModal(false)} className="btn-secondary" style={{ flex: 1 }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={executeClearDatabase} style={{ flex: 1, padding: '0.6rem 1.5rem', background: '#ef4444', color: 'white', borderRadius: 'var(--radius)', fontWeight: '600', border: 'none', cursor: 'pointer' }}>{t('common.deleteAll', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Preview Modal */}
            {importPreview && !importProgress && (
                <div style={modalOverlay} onClick={() => setImportPreview(null)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '600px', width: '90%' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><FileSpreadsheet size={20} color="var(--accent)" /> {t('materials.importPreviewTitle', {}, language)}</h3>
                            <button onClick={() => setImportPreview(null)} style={{ background: 'transparent', color: 'var(--text-secondary)' }}><X size={20} /></button>
                        </div>

                        <div style={{ padding: '1rem', background: 'rgba(59, 130, 246, 0.1)', borderRadius: 'var(--radius)', marginBottom: '1.5rem' }}>
                            <p style={labelStyle}>{t('materials.fileDetected', {}, language)}</p>
                            <p style={{ fontWeight: '600' }}>{importPreview.fileName}</p>
                        </div>

                        <div style={{ padding: '1.5rem', background: 'var(--glass-bg)', borderRadius: 'var(--radius)', textAlign: 'center', marginBottom: '1.5rem' }}>
                            <p style={{ fontSize: '2.5rem', fontWeight: '700', color: 'var(--accent)', lineHeight: 1 }}>{importPreview.count.toLocaleString()}</p>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>{t('materials.validMaterialsFound', {}, language)}</p>
                        </div>

                        {importPreview.count > 0 && (
                            <div style={{ marginBottom: '1.5rem', maxHeight: '200px', overflow: 'auto', borderRadius: 'var(--radius)', border: '1px solid var(--glass-border)' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                    <thead>
                                        <tr style={{ background: 'var(--secondary)', position: 'sticky', top: 0 }}>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>{t('common.mpn', {}, language)}</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>{t('materials.atjPartNoInternal', {}, language)}</th>
                                            <th style={{ padding: '0.5rem', textAlign: 'left' }}>{t('common.description', {}, language)}</th>
                                            {user?.permissions?.canViewPrices && <th style={{ padding: '0.5rem', textAlign: 'left' }}>{t('common.price', {}, language)}</th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {importPreview.items.slice(0, 10).map((item, i) => (
                                            <tr key={i} style={{ borderBottom: '1px solid var(--glass-border)' }}>
                                                <td style={{ padding: '0.4rem 0.5rem', fontWeight: item.mpn ? '600' : '400', color: item.mpn ? 'var(--text-primary)' : 'var(--text-secondary)' }}>{item.mpn || '—'}</td>
                                                <td style={{ padding: '0.4rem 0.5rem' }}>{item.atjPartNo || item.partNo || '—'}</td>
                                                <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-secondary)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.description || '—'}</td>
                                                {user?.permissions?.canViewPrices && (
                                                    <td style={{ padding: '0.4rem 0.5rem' }}>{item.currentPrice > 0 ? `${item.currency || 'USD'} ${Number(item.currentPrice).toFixed(2)} ` : '—'}</td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {importPreview.count > 10 && (
                                    <p style={{ padding: '0.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{t('materials.moreRows', { count: (importPreview.count - 10).toLocaleString() }, language)}</p>
                                )}
                            </div>
                        )}

                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                            <button onClick={() => setImportPreview(null)} className="btn-secondary" style={{ padding: '0.6rem 1.5rem' }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={confirmImport} disabled={!!activeImportId} className="btn-primary" style={{ padding: '0.6rem 1.5rem', opacity: activeImportId ? 0.7 : 1 }}>{activeImportId ? t('materials.importingMaterials', {}, language) : t('materials.confirmImport', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Paste from Excel Modal */}
            {showPasteModal && (
                <div style={modalOverlay} onClick={() => setShowPasteModal(false)}>
                    <div className="glass-card" style={{ padding: '2rem', maxWidth: '700px', width: '90%' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                            <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Clipboard size={20} color="var(--accent)" /> {t('materials.pasteFromExcel', {}, language)}</h3>
                            <button onClick={() => setShowPasteModal(false)} style={{ background: 'transparent', color: 'var(--text-secondary)' }}><X size={20} /></button>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.85rem' }}>
                            {t('materials.pasteInstructions', {}, language)}
                        </p>
                        <textarea
                            value={pasteContent}
                            onChange={e => setPasteContent(e.target.value)}
                            onPaste={e => {
                                e.preventDefault();
                                const text = e.clipboardData.getData('text/plain');
                                setPasteContent(text);
                            }}
                            placeholder={t('materials.pasteExcelPlaceholder', {}, language)}
                            style={{
                                width: '100%', minHeight: '200px', padding: '1rem',
                                background: 'var(--secondary)', color: 'var(--text-primary)',
                                border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)',
                                fontFamily: 'monospace', fontSize: '0.8rem', resize: 'vertical'
                            }}
                        />
                        {pasteContent && (
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                                {t('materials.dataRowsDetected', { count: pasteContent.trim().split('\n').length - 1 }, language)}
                            </p>
                        )}
                        {error && <p style={{ color: '#ef4444', fontSize: '0.85rem', marginTop: '0.5rem' }}>{error}</p>}
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                            <button onClick={() => { setShowPasteModal(false); setPasteContent(''); }} className="btn-secondary" style={{ padding: '0.6rem 1.5rem' }}>{t('common.cancel', {}, language)}</button>
                            <button onClick={handlePasteImport} className="btn-primary" style={{ padding: '0.6rem 1.5rem' }}>{t('materials.importData', {}, language)}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add/Edit Drawer */}
            {showModal && (
                <div className="drawer-overlay" onClick={() => setShowModal(false)}>
                    <div className="drawer-content" style={{ padding: '2.5rem', maxWidth: '75%' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                            <h2 style={{ fontSize: '1.5rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                                {editingMaterial ? t('materials.editMaterial', {}, language) : t('materials.addNewMaterial', {}, language)}
                            </h2>
                            <button onClick={() => setShowModal(false)} style={{ background: 'var(--secondary)', border: '1px solid var(--glass-border)', padding: '0.5rem', borderRadius: '50%', color: 'var(--text-secondary)' }}><X size={20} /></button>
                        </div>

                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', paddingBottom: '2rem' }}>
                            <div className="glass-card" style={{ padding: '1.5rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)' }}>
                                <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--accent)', letterSpacing: '0.1em', marginBottom: '1rem' }}>{t('materials.identifiersSection', {}, language)}</p>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div>
                                        <label style={labelStyle}>{t('materials.mpnVendorRequired', {}, language)}</label>
                                        <input value={form.mpn} onChange={e => setForm({ ...form, mpn: e.target.value })} style={{ width: '100%' }} placeholder={t('materials.primaryIdentifier', {}, language)} />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>{t('materials.atjPartNoInternal', {}, language)}</label>
                                        <input value={form.atjPartNo} onChange={e => setForm({ ...form, atjPartNo: e.target.value })} style={{ width: '100%' }} placeholder={t('materials.atjPartNoPlaceholder', {}, language)} />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>{t('materials.partNumber', {}, language)}</label>
                                        <input value={form.partNo} onChange={e => setForm({ ...form, partNo: e.target.value })} style={{ width: '100%' }} disabled={!!editingMaterial} placeholder={t('materials.autoSetFromMpn', {}, language)} />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>{t('materials.bomLevel', {}, language)}</label>
                                        <input value={form.level} onChange={e => setForm({ ...form, level: e.target.value })} style={{ width: '100%' }} placeholder={t('materials.levelExample', {}, language)} />
                                    </div>
                                </div>
                            </div>

                            <div className="glass-card" style={{ padding: '1.5rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)' }}>
                                <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: '#8b5cf6', letterSpacing: '0.1em', marginBottom: '1rem' }}>{t('materials.bomReferenceSection', {}, language)}</p>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                    <div>
                                        <label style={labelStyle}>{t('materials.productAtjPartNo', {}, language)}</label>
                                        <input value={form.productAtj} onChange={e => setForm({ ...form, productAtj: e.target.value })} style={{ width: '100%' }} />
                                    </div>
                                    <div>
                                        <label style={labelStyle}>{t('materials.parentAtjPartNo', {}, language)}</label>
                                        <input value={form.parentAtj} onChange={e => setForm({ ...form, parentAtj: e.target.value })} style={{ width: '100%' }} />
                                    </div>
                                </div>
                            </div>

                            <div className="glass-card" style={{ padding: '1.5rem', background: 'var(--secondary)', border: '1px solid var(--glass-border)' }}>
                                <p style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--accent)', letterSpacing: '0.1em', marginBottom: '1rem' }}>{t('materials.detailsPricingSection', {}, language)}</p>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <div>
                                        <label style={labelStyle}>{t('common.description', {}, language)}</label>
                                        <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} style={{ width: '100%' }} />
                                    </div>
                                    {user?.permissions?.canViewPrices && (
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '1rem' }}>
                                            <div>
                                                <label style={labelStyle}>{t('common.price', {}, language)}</label>
                                                <input type="number" step="0.0001" value={form.currentPrice} onChange={e => setForm({ ...form, currentPrice: e.target.value })} style={{ width: '100%' }} />
                                            </div>
                                            <div>
                                                <label style={labelStyle}>{t('common.currency', {}, language)}</label>
                                                <select value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value })} style={{ width: '100%' }}>
                                                    <option value="JPY">JPY (¥)</option>
                                                    <option value="USD">USD ($)</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label style={labelStyle}>{t('common.unit', {}, language)}</label>
                                                <input value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} style={{ width: '100%' }} />
                                            </div>
                                            <div>
                                                <label style={labelStyle}>{t('common.category', {}, language)}</label>
                                                <input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} style={{ width: '100%' }} />
                                            </div>
                                        </div>
                                    )}
                                    {!user?.permissions?.canViewPrices && (
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                            <div>
                                                <label style={labelStyle}>{t('common.unit', {}, language)}</label>
                                                <input value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })} style={{ width: '100%' }} />
                                            </div>
                                            <div>
                                                <label style={labelStyle}>{t('common.category', {}, language)}</label>
                                                <input value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} style={{ width: '100%' }} />
                                            </div>
                                        </div>
                                    )}
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={labelStyle}>{t('materials.vendorLabel', {}, language)}</label>
                                            <input value={form.vendor} onChange={e => setForm({ ...form, vendor: e.target.value })} style={{ width: '100%' }} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>{t('materials.vendorCodeLabel', {}, language)}</label>
                                            <input value={form.vendorCode} onChange={e => setForm({ ...form, vendorCode: e.target.value })} style={{ width: '100%' }} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>{t('materials.specsLabel', {}, language)}</label>
                                            <input value={form.specs} onChange={e => setForm({ ...form, specs: e.target.value })} style={{ width: '100%' }} />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {error && <p style={{ color: '#ef4444', fontSize: '0.875rem' }}>{error}</p>}
                            <div style={{ position: 'sticky', bottom: 0, background: 'var(--primary)', padding: '1rem 0', borderTop: '1px solid var(--glass-border)', marginTop: 'auto' }}>
                                <button type="submit" className="btn-primary" style={{ width: '100%', padding: '1rem' }}>
                                    {editingMaterial ? t('materials.updateMaterial', {}, language) : t('materials.addMaterial', {}, language)}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Sticky Header */}
            <div ref={stickyHeaderRef} style={{ position: 'sticky', top: 0, zIndex: 20, background: 'linear-gradient(to bottom, rgba(243,244,246,1) 0%, rgba(243,244,246,0.97) 85%, rgba(243,244,246,0) 100%)', paddingTop: '0.5rem', paddingBottom: '0.75rem' }}>
                <header style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                        <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <Database size={22} color="var(--accent)" /> {t('materials.databaseTitle', {}, language)}
                        </h1>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                            {t('materials.databaseSubtitle', {}, language)}
                        </p>
                    </div>

                    {/* Material Indicators */}
                    <div style={{ display: 'flex', gap: '0.75rem', flex: 1, justifySelf: 'center', margin: '0 1.5rem' }}>
                        <div className="glass-card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: '160px', background: 'white' }}>
                            <div style={{ background: 'var(--accent-subtle)', color: 'var(--accent)', padding: '0.4rem', borderRadius: '8px', display: 'flex' }}>
                                <Database size={16} />
                            </div>
                            <div>
                                <p style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{totalCount.toLocaleString()}</p>
                                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em', marginTop: '0.1rem' }}>{t('materials.totalItems', {}, language)}</p>
                            </div>
                        </div>
                        <div className="glass-card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: '160px', background: 'white' }}>
                            <div style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.4rem', borderRadius: '8px', display: 'flex' }}>
                                <TrendingUp size={16} />
                            </div>
                            <div>
                                <p style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>{materials.filter(m => { const d = new Date(m.updated_at || m.created_at || Date.now()); return d > new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); }).length}</p>
                                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em', marginTop: '0.1rem' }}>{t('materials.active7d', {}, language)}</p>
                            </div>
                        </div>
                        {user?.permissions?.canViewPrices && (
                            <div className="glass-card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: '140px', background: 'white' }}>
                                <div style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', padding: '0.4rem', borderRadius: '8px', display: 'flex' }}>
                                    <DollarSign size={16} />
                                </div>
                                <div>
                                    <p style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--text-primary)', lineHeight: 1 }}>¥{currentRate}</p>
                                    <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.02em', marginTop: '0.1rem' }}>{t('materials.jpyRate', {}, language)}</p>
                                </div>
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', position: 'relative', zIndex: 10 }}>
                        {(user?.role === 'admin' || user?.role === 'pm') && (
                            <button onClick={handleClearDatabase} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem', color: '#ef4444', borderColor: '#ef4444', background: 'rgba(239, 68, 68, 0.05)' }} title={t('materials.clearEntireDatabase', {}, language)}>
                                <Trash2 size={15} /> <span style={{ display: window.innerWidth > 600 ? 'inline' : 'none' }}>{t('materials.clearDbShort', {}, language)}</span>
                            </button>
                        )}
                        <input type="file" accept=".xlsx,.xls,.csv" ref={fileInputRef} onChange={handleFileUpload} style={{ display: 'none' }} />

                        {perms.canGenerateReports && (
                            <button onClick={handleBackgroundReport} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem', background: 'rgba(79, 70, 229, 0.05)', color: 'var(--accent)', border: '1px solid var(--accent-glow)' }}>
                                <Clock size={15} /> {t('materials.reportShort', {}, language)}
                            </button>
                        )}
                        <button onClick={handleExport} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                            <Download size={15} /> {t('quotation.exportList', {}, language)}{selectedRows.size > 0 ? ` (${selectedRows.size})` : ''}
                        </button>

                        {perms.canEditMaterials && (
                            <>
                                <button onClick={() => setShowPasteModal(true)} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                                    <Clipboard size={15} /> {t('materials.pasteShort', {}, language)}
                                </button>
                                <button onClick={() => fileInputRef.current?.click()} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                                    <Upload size={15} /> {t('materials.uploadShort', {}, language)}
                                </button>
                                <button onClick={openAdd} className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}>
                                    <Plus size={15} /> {t('materials.addShort', {}, language)}
                                </button>
                            </>
                        )}
                    </div>
                </header>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                    <div className="glass-card" style={{ flex: 1, padding: '0.45rem 0.85rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Search size={18} color="var(--text-secondary)" />
                        <input placeholder={t('materials.searchPlaceholder', {}, language)} value={searchTerm} onChange={e => handleSearchChange(e.target.value)} style={{ width: '100%', background: 'transparent', border: 'none', fontSize: '0.9rem' }} />
                    </div>
                    <div className="glass-card" style={{ padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value)}
                            style={{ background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
                        >
                            <option value="date-desc">{t('materials.sortRecentlyUpdated', {}, language)}</option>
                            <option value="date-asc">{t('common.sortOldestFirst', {}, language)}</option>
                            <option value="mpn-asc">{t('materials.sortMpnAsc', {}, language)}</option>
                            <option value="mpn-desc">{t('materials.sortMpnDesc', {}, language)}</option>
                            <option value="price-desc">{t('common.sortHighestPrice', {}, language)}</option>
                            <option value="price-asc">{t('common.sortLowestPrice', {}, language)}</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Selection Action Bar */}
            {
                selectedRows.size > 0 && (
                    <div style={{ background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', padding: '0.75rem 1rem', borderRadius: 'var(--radius)', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--accent)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <CheckSquare size={18} /> {t('materials.selectedCount', { count: selectedRows.size }, language)}
                        </span>
                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <button onClick={handleExport} className="btn-secondary" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Download size={16} /> {t('materials.exportSelected', {}, language)}
                            </button>
                            {perms.canEditMaterials && (
                                <button onClick={handleBatchDelete} style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', borderRadius: 'var(--radius)', fontWeight: '600', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <Trash2 size={16} /> {t('materials.deleteSelected', {}, language)}
                                </button>
                            )}
                            <button onClick={() => setSelectedRows(new Set())} style={{ padding: '0.4rem 1rem', fontSize: '0.85rem', background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--glass-border)', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
                                {t('common.clear', {}, language)}
                            </button>
                        </div>
                    </div>
                )
            }

            <div className="glass-card" style={{ overflow: 'visible' }}>
                {loading && materials.length === 0 ? (
                    <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <RefreshCw className="animate-spin" size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} color="var(--accent)" />
                        <p>{t('materials.loadingMaterials', {}, language)}</p>
                    </div>
                ) : !loading && materials.length === 0 ? (
                    <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        <Database size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                        <p>{t('materials.noMaterialsFound', {}, language)}</p>
                    </div>
                ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px' }}>
                        <thead style={{ position: 'sticky', top: stickyHeaderHeight, zIndex: 15 }}>
                            <tr style={{ borderBottom: '1px solid var(--glass-border)', color: 'var(--text-secondary)', fontSize: '0.85rem', background: 'white', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                                <th style={{ padding: '0.75rem 0.5rem', textAlign: 'center', width: '40px' }}>
                                    <input type="checkbox" checked={materials.length > 0 && selectedRows.size === materials.length} onChange={toggleSelectAll} style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: 'var(--accent)' }} />
                                </th>
                                <th style={{ padding: '1rem', textAlign: 'left', width: '30px' }}></th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('materials.mpnVendor', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('materials.atjPartNoInternal', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('common.description', {}, language)}</th>
                                {user?.permissions?.canViewPrices && <th style={{ padding: '1rem', textAlign: 'right' }}>{t('materials.priceOriginalCurrency', {}, language)}</th>}
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('materials.vendorCode', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('common.category', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'left' }}>{t('common.updated', {}, language)}</th>
                                <th style={{ padding: '1rem', textAlign: 'center' }}>{t('common.actions', {}, language)}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materials.map((m, idx) => {
                                const ccy = m.currency || 'USD';
                                const ccySymbol = ccy === 'JPY' ? '¥' : '$';
                                const ccyColor = ccy === 'JPY' ? '#e11d48' : '#059669';
                                return (
                                    <Fragment key={m.id || m.partNo || `mat-${m.mpn}-${idx}`}>
                                        <tr style={{ borderBottom: '1px solid var(--glass-border)', transition: 'background 0.15s', background: selectedRows.has(m.partNo) ? 'rgba(59, 130, 246, 0.08)' : 'transparent' }}>
                                            <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                                <input type="checkbox" checked={selectedRows.has(m.partNo)} onChange={() => toggleSelect(m.partNo)} style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: 'var(--accent)' }} />
                                            </td>
                                            <td style={{ padding: '0.75rem', paddingLeft: '0.5rem', cursor: 'pointer' }} onClick={() => setExpandedRow(expandedRow === m.partNo ? null : m.partNo)}>
                                                {user?.permissions?.canViewPrices && m.priceHistory?.length > 0 && (
                                                    expandedRow === m.partNo ? <ChevronUp size={16} color="var(--accent)" /> : <ChevronDown size={16} color="var(--text-secondary)" />
                                                )}
                                            </td>
                                            <EditableCell material={m} field="mpn" style={{ fontWeight: '600' }}>{m.mpn || '—'}</EditableCell>
                                            <EditableCell material={m} field="atjPartNo" style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{m.atjPartNo || m.partNo || '—'}</EditableCell>
                                            <EditableCell material={m} field="description" style={{ color: 'var(--text-secondary)', maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.description || '—'}</EditableCell>
                                            {user?.permissions?.canViewPrices && (
                                                <EditableCell material={m} field="currentPrice" style={{ fontWeight: '600', textAlign: 'right' }}>
                                                    {Number(m.currentPrice) > 0 ? (
                                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', justifyContent: 'flex-end', width: '100%' }}>
                                                            <span style={{ color: ccyColor }}>{ccySymbol}{Number(m.currentPrice).toLocaleString('en-US', { minimumFractionDigits: ccy === 'JPY' ? 0 : 2, maximumFractionDigits: ccy === 'JPY' ? 0 : 2 })}</span>
                                                            <span style={{ fontSize: '0.6rem', padding: '0.05rem 0.3rem', background: ccy === 'JPY' ? 'rgba(225,29,72,0.1)' : 'rgba(5,150,105,0.1)', color: ccyColor, borderRadius: '3px', fontWeight: '700' }}>{ccy}</span>
                                                        </span>
                                                    ) : <div style={{ textAlign: 'right', width: '100%' }}>—</div>}
                                                </EditableCell>
                                            )}
                                            <EditableCell material={m} field="vendor" style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                                <div>{m.vendor || '—'}</div>
                                                {m.vendorCode && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{m.vendorCode}</div>}
                                            </EditableCell>
                                            <EditableCell material={m} field="category">
                                                <span style={{ padding: '0.15rem 0.6rem', background: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6', borderRadius: '100px', fontSize: '0.75rem', fontWeight: '600' }}>{m.category}</span>
                                            </EditableCell>
                                            <td style={{ padding: '1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{m.updatedAt ? new Date(m.updatedAt).toLocaleDateString() : '—'}</td>
                                            <td style={{ padding: '1rem', textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center' }}>
                                                    {perms.canEditMaterials && (
                                                        <button onClick={() => openEdit(m)} style={{ background: 'rgba(59, 130, 246, 0.1)', color: 'var(--accent)', padding: '0.4rem', borderRadius: '8px' }}><Edit3 size={16} /></button>
                                                    )}
                                                    {perms.canEditMaterials && (
                                                        <button onClick={() => setShowDeleteModal(m)} style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', padding: '0.4rem', borderRadius: '8px' }}><Trash2 size={16} /></button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                        {expandedRow === m.partNo && m.priceHistory?.length > 0 && (
                                            <tr key={`${m.partNo} -history`}>
                                                <td colSpan={10} style={{ padding: '0 1rem 1rem 3rem', background: 'var(--accent-subtle)' }}>
                                                    <p style={{ fontWeight: '600', marginBottom: '0.75rem', marginTop: '0.75rem', fontSize: '0.85rem', color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                        <Clock size={14} /> {t('materials.priceHistory', {}, language)}
                                                    </p>
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                                        {m.priceHistory.map((h, i) => {
                                                            const diff = Number(h.newPrice) - Number(h.price);
                                                            return (
                                                                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.5rem 0.75rem', background: 'var(--glass-bg)', borderRadius: '8px', fontSize: '0.85rem' }}>
                                                                    <span style={{ color: 'var(--text-secondary)' }}>{new Date(h.date).toLocaleString()}</span>
                                                                    <span style={{ color: 'var(--text-secondary)', marginLeft: 'auto' }}>${Number(h.price).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                    <span>→</span>
                                                                    <span style={{ fontWeight: '600' }}>${Number(h.newPrice).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                                                    <span style={{ color: diff > 0 ? '#ef4444' : '#22c55e', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.2rem', minWidth: '70px', justifyContent: 'flex-end' }}>
                                                                        {diff > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                                                                        {diff > 0 ? '+' : ''}{diff.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                    </span>
                                                                    <span style={{ color: 'var(--text-secondary)', marginLeft: '1rem' }}>{t('materials.changedBy', { user: h.changedBy }, language)}</span>
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>

            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} style={{ height: '1px' }} />

            {/* Loading more indicator */}
            {
                loadingMore && (
                    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.6rem', padding: '1.5rem', color: 'var(--text-secondary)' }}>
                        <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                        <span style={{ fontSize: '0.85rem' }}>{t('common.loadingMore', {}, language)}</span>
                    </div>
                )
            }

            {/* Bottom status */}
            <p style={{ marginTop: '1rem', color: 'var(--text-secondary)', fontSize: '0.8rem', textAlign: 'center' }}>
                {materials.length > 0 && (
                    <>
                        {t('materials.showingSummary', { shown: materials.length.toLocaleString(), total: totalCount.toLocaleString(), suffix: totalCount !== 1 ? 's' : '' }, language)}
                        {searchTerm && ` ${t('materials.filteredSuffix', {}, language)}`}
                        {hasMore && ` ${t('materials.scrollForMore', {}, language)}`}
                        {!hasMore && materials.length > 0 && ` ${t('materials.allLoaded', {}, language)}`}
                    </>
                )}
            </p>

            <style>{`
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
            `}</style>

            {mergePreview && (
                <MergeConflictModal
                    conflicts={mergePreview.conflicts}
                    toAdd={mergePreview.toAdd}
                    toUpdate={mergePreview.toUpdate}
                    onConfirm={handleMergeConfirm}
                    onCancel={() => setMergePreview(null)}
                />
            )}
        </div >
    );
}
