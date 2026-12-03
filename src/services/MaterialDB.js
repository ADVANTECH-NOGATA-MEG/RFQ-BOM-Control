/**
 * MaterialDB — IndexedDB storage engine for 150K+ material records.
 *
 * Object Store: "materials"
 *   keyPath: "partNo"
 *   Indexes: mpn, atjPartNo, updatedAt, category, vendor
 *
 * All public methods are async.
 */

const DB_NAME = 'rfq_materials_db';
const DB_VERSION = 2;
const STORE_NAME = 'materials';
const LS_KEY = 'rfq_materials'; // legacy localStorage key for migration

let _db = null;

function open() {
    if (_db) return Promise.resolve(_db);

    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            let store;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                store = db.createObjectStore(STORE_NAME, { keyPath: 'partNo' });
                store.createIndex('mpn', 'mpn', { unique: false });
                store.createIndex('atjPartNo', 'atjPartNo', { unique: false });
                store.createIndex('updatedAt', 'updatedAt', { unique: false });
                store.createIndex('category', 'category', { unique: false });
                store.createIndex('vendor', 'vendor', { unique: false });
                store.createIndex('currency', 'currency', { unique: false });
            } else {
                store = e.target.transaction.objectStore(STORE_NAME);
                if (!store.indexNames.contains('currency')) {
                    store.createIndex('currency', 'currency', { unique: false });
                }
            }
        };

        req.onsuccess = (e) => {
            _db = e.target.result;
            resolve(_db);
        };

        req.onerror = (e) => reject(e.target.error);
    });
}

/** Run a single readwrite transaction helper */
function tx(mode = 'readonly') {
    return open().then(db => {
        const transaction = db.transaction(STORE_NAME, mode);
        return transaction.objectStore(STORE_NAME);
    });
}

/** Promise-wrap an IDBRequest */
function req(idbReq) {
    return new Promise((resolve, reject) => {
        idbReq.onsuccess = () => resolve(idbReq.result);
        idbReq.onerror = () => reject(idbReq.error);
    });
}

// ────────────────────────────────────────────────────
// Public API
// ────────────────────────────────────────────────────

export const MaterialDB = {

    _sanitize: (item) => {
        if (!item) return item;
        const textFields = ['description', 'vendor', 'specs', 'category', 'unit', 'currency', 'partNo', 'mpn', 'atjPartNo'];
        textFields.forEach(f => {
            if (typeof item[f] === 'string') {
                item[f] = item[f].trim().replace(/<[^>]*>?/gm, '');
            }
        });
        return item;
    },

    /** Initialise DB and migrate localStorage data if present */
    init: async () => {
        await open();

        // One-time migration from localStorage
        const legacy = localStorage.getItem(LS_KEY);
        if (legacy) {
            try {
                const items = JSON.parse(legacy);
                if (Array.isArray(items) && items.length > 0) {
                    await MaterialDB.importBatch(items, null, null, true);
                    localStorage.removeItem(LS_KEY);
                    console.log(`[MaterialDB] Migrated ${items.length} records from localStorage → IndexedDB`);
                }
            } catch (err) {
                console.error('[MaterialDB] Migration error:', err);
            }
        }
    },

    // ─── Counts ──────────────────────────────────────
    getCount: async () => {
        const store = await tx('readonly');
        return req(store.count());
    },

    // ─── Single-record operations ────────────────────
    get: async (partNo) => {
        if (!partNo) return null;
        const store = await tx('readonly');
        return (await req(store.get(partNo))) || null;
    },

    getByMPN: async (mpn) => {
        if (!mpn) return null;
        const store = await tx('readonly');
        const idx = store.index('mpn');
        return (await req(idx.get(mpn))) || null;
    },

    getByATJ: async (atjPartNo) => {
        if (!atjPartNo) return null;
        const store = await tx('readonly');
        const idx = store.index('atjPartNo');
        return (await req(idx.get(atjPartNo))) || null;
    },

    /** Smart lookup: MPN → ATJ → partNo */
    findSmart: async (mpn, atjPartNo) => {
        return (await MaterialDB.getByMPN(mpn))
            || (await MaterialDB.getByATJ(atjPartNo))
            || (await MaterialDB.get(mpn || atjPartNo))
            || null;
    },

    // ─── Save / Delete ───────────────────────────────
    save: async (material, changedBy = 'System') => {
        if (!material.partNo) {
            material.partNo = material.mpn || material.atjPartNo || `TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        }

        MaterialDB._sanitize(material);

        const existing = await MaterialDB.get(material.partNo);
        const now = new Date().toISOString();

        if (existing) {
            // Price history
            if (Number(existing.currentPrice) !== Number(material.currentPrice) && Number(material.currentPrice) > 0) {
                const history = existing.priceHistory || [];
                history.push({ price: existing.currentPrice, newPrice: material.currentPrice, date: now, changedBy });
                if (history.length > 20) history.splice(0, history.length - 20);
                material.priceHistory = history;
            } else {
                material.priceHistory = existing.priceHistory || [];
            }
            material.createdAt = existing.createdAt;
            material.updatedAt = now;
            // Preserve fields
            const fields = ['mpn', 'atjPartNo', 'productAtj', 'parentAtj', 'vendor', 'specs', 'level', 'description', 'unit', 'category', 'currency'];
            fields.forEach(f => {
                if (material[f] === undefined || material[f] === null) material[f] = existing[f] || '';
            });
        } else {
            material.priceHistory = material.priceHistory || [];
            material.createdAt = now;
            material.updatedAt = now;
            const fields = ['mpn', 'atjPartNo', 'productAtj', 'parentAtj', 'vendor', 'specs', 'level', 'description'];
            fields.forEach(f => material[f] = material[f] || '');
            material.currency = material.currency || 'JPY';
        }

        const store = await tx('readwrite');
        await req(store.put(material));
        return { success: true };
    },

    delete: async (partNo) => {
        const store = await tx('readwrite');
        await req(store.delete(partNo));
    },

    deleteBatch: async (partNos) => {
        if (!partNos || partNos.length === 0) return 0;
        const db = await open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            let count = 0;

            partNos.forEach(id => {
                store.delete(id);
                count++;
            });

            transaction.oncomplete = () => resolve(count);
            transaction.onerror = () => reject(transaction.error);
        });
    },

    clearAll: async () => {
        const db = await open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const req = store.clear();

            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(req.error);
        });
    },

    // ─── Paginated retrieval ─────────────────────────
    getPage: async (page = 1, pageSize = 50, sortBy = 'date-desc') => {
        const all = await MaterialDB._getAllSorted(sortBy);
        const start = (page - 1) * pageSize;
        return {
            items: all.slice(start, start + pageSize),
            total: all.length,
            page,
            pageSize,
            totalPages: Math.ceil(all.length / pageSize),
        };
    },

    // ─── Search with pagination ──────────────────────
    search: async (term, page = 1, pageSize = 50, sortBy = 'date-desc') => {
        if (!term || !term.trim()) return MaterialDB.getPage(page, pageSize, sortBy);

        const lowerTerm = term.trim().toLowerCase();
        const all = await MaterialDB._getAllSorted(sortBy);

        const filtered = all.filter(m =>
            (m.partNo || '').toLowerCase().includes(lowerTerm) ||
            (m.mpn || '').toLowerCase().includes(lowerTerm) ||
            (m.atjPartNo || '').toLowerCase().includes(lowerTerm) ||
            (m.description || '').toLowerCase().includes(lowerTerm) ||
            (m.vendor || '').toLowerCase().includes(lowerTerm) ||
            (m.category || '').toLowerCase().includes(lowerTerm)
        );

        const start = (page - 1) * pageSize;
        return {
            items: filtered.slice(start, start + pageSize),
            total: filtered.length,
            page,
            pageSize,
            totalPages: Math.ceil(filtered.length / pageSize),
        };
    },

    // ─── Autocomplete search (for BOMTable, returns top N) ─────
    searchAutocomplete: async (term, limit = 5) => {
        if (!term || term.length < 2) return [];
        const lower = term.toLowerCase();
        const store = await tx('readonly');
        return new Promise((resolve) => {
            const results = [];
            const cursorReq = store.openCursor();
            cursorReq.onsuccess = (e) => {
                const cursor = e.target.result;
                if (!cursor || results.length >= limit) {
                    resolve(results);
                    return;
                }
                const m = cursor.value;
                if (
                    (m.partNo && m.partNo.toLowerCase().includes(lower)) ||
                    (m.mpn && m.mpn.toLowerCase().includes(lower)) ||
                    (m.atjPartNo && m.atjPartNo.toLowerCase().includes(lower))
                ) {
                    results.push(m);
                }
                cursor.continue();
            };
            cursorReq.onerror = () => resolve([]);
        });
    },

    // ─── Full export (for Excel) ─────────────────────
    getAll: async () => {
        const store = await tx('readonly');
        return req(store.getAll());
    },

    // ─── Batch import with progress ──────────────────
    /**
     * @param {Array} items
     * @param {string} changedBy
     * @param {Function|null} onProgress  — called with { processed, total, added, updated, skipped }
     * @param {boolean} raw — if true, puts items directly (used for migration)
     */
    importBatch: async (items, changedBy = 'System', onProgress = null, raw = false) => {
        const db = await open();
        let added = 0, updated = 0, skipped = 0;
        const errors = [];
        const CHUNK = 500;

        for (let i = 0; i < items.length; i += CHUNK) {
            const chunk = items.slice(i, i + CHUNK);

            await new Promise((resolve, reject) => {
                const transaction = db.transaction(STORE_NAME, 'readwrite');
                const store = transaction.objectStore(STORE_NAME);

                chunk.forEach((item, ci) => {
                    const globalIdx = i + ci;

                    if (raw) {
                        // Direct put for migration
                        store.put(item);
                        added++;
                        return;
                    }

                    if (!item.partNo && !item.mpn && !item.atjPartNo) {
                        skipped++;
                        errors.push(`Row ${globalIdx + 1}: Missing identifier.`);
                        return;
                    }

                    // Ensure partNo
                    if (!item.partNo) {
                        item.partNo = item.mpn || item.atjPartNo || `TMP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
                    }

                    MaterialDB._sanitize(item);

                    const getReq = store.get(item.partNo);
                    getReq.onsuccess = () => {
                        const existing = getReq.result;
                        const now = new Date().toISOString();

                        if (existing) {
                            const merged = { ...existing, ...item };
                            merged.currentPrice = item.currentPrice ?? existing.currentPrice;
                            // Price history
                            if (Number(existing.currentPrice) !== Number(merged.currentPrice) && Number(merged.currentPrice) > 0) {
                                const hist = existing.priceHistory || [];
                                hist.push({ price: existing.currentPrice, newPrice: merged.currentPrice, date: now, changedBy });
                                if (hist.length > 20) hist.splice(0, hist.length - 20);
                                merged.priceHistory = hist;
                            } else {
                                merged.priceHistory = existing.priceHistory || [];
                            }
                            merged.createdAt = existing.createdAt;
                            merged.updatedAt = now;
                            store.put(merged);
                            updated++;
                        } else {
                            const newMat = {
                                ...item,
                                priceHistory: [],
                                createdAt: now,
                                updatedAt: now,
                                currentPrice: Number(item.currentPrice) || 0,
                            };
                            const defaults = ['mpn', 'atjPartNo', 'productAtj', 'parentAtj', 'vendor', 'specs', 'level', 'description'];
                            defaults.forEach(f => newMat[f] = newMat[f] || '');
                            newMat.unit = newMat.unit || 'pcs';
                            newMat.category = newMat.category || 'General';
                            newMat.currency = newMat.currency || 'JPY';
                            store.put(newMat);
                            added++;
                        }
                    };
                });
                transaction.oncomplete = () => resolve();
                transaction.onerror = () => reject(transaction.error);
                transaction.onabort = () => reject(new Error('Transaction aborted'));
            });

            // Report progress after each chunk
            if (onProgress) {
                onProgress({ processed: Math.min(i + CHUNK, items.length), total: items.length, added, updated, skipped });
            }

            // Yield to UI thread
            await new Promise(r => setTimeout(r, 0));
        }

        return { added, updated, skipped, errors };
    },

    // ─── Internal helpers ────────────────────────────
    _getAllSorted: async (sortBy = 'date-desc') => {
        const store = await tx('readonly');
        const all = await req(store.getAll());

        const sorters = {
            'date-desc': (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0),
            'date-asc': (a, b) => new Date(a.updatedAt || a.createdAt || 0) - new Date(b.updatedAt || b.createdAt || 0),
            'mpn-asc': (a, b) => (a.mpn || a.partNo || '').localeCompare(b.mpn || b.partNo || ''),
            'mpn-desc': (a, b) => (b.mpn || b.partNo || '').localeCompare(a.mpn || a.partNo || ''),
            'price-desc': (a, b) => (Number(b.currentPrice) || 0) - (Number(a.currentPrice) || 0),
            'price-asc': (a, b) => (Number(a.currentPrice) || 0) - (Number(b.currentPrice) || 0),
        };

        if (sorters[sortBy]) all.sort(sorters[sortBy]);
        return all;
    },
};
