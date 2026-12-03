/**
 * BOMComparer — Utility to compare two BOMs side-by-side.
 * Prioritizes Part Number (`partNo`, fallback to `mpn` or `atjPartNo`) as the unique identifier.
 */

export const BOMComparer = {
    compare: (bomA, bomB) => {
        if (!bomA || !bomB) return [];

        const mapA = new Map();
        (bomA.items || []).forEach(item => {
            const key = BOMComparer.getKey(item);
            if (key) mapA.set(key, item);
        });

        const mapB = new Map();
        (bomB.items || []).forEach(item => {
            const key = BOMComparer.getKey(item);
            if (key) mapB.set(key, item);
        });

        const results = [];
        const allKeys = new Set([...mapA.keys(), ...mapB.keys()]);

        allKeys.forEach(key => {
            const itemA = mapA.get(key);
            const itemB = mapB.get(key);

            if (itemA && !itemB) {
                // Removed
                results.push({ key, status: 'removed', oldItem: itemA, newItem: null });
            } else if (!itemA && itemB) {
                // Added
                results.push({ key, status: 'added', oldItem: null, newItem: itemB });
            } else {
                // Exists in both, check for changes in Qty, Price, description
                let modifiedFields = [];
                const diffValues = {};

                if (Number(itemA.qty) !== Number(itemB.qty)) {
                    modifiedFields.push('qty');
                    diffValues.qty = { old: itemA.qty, new: itemB.qty };
                }
                if (Number(itemA.unitPrice) !== Number(itemB.unitPrice)) {
                    modifiedFields.push('price');
                    diffValues.price = { old: itemA.unitPrice, new: itemB.unitPrice };
                }
                if (itemA.description !== itemB.description) {
                    // Description change is very common and maybe noisy, but we can track it
                    modifiedFields.push('description');
                    diffValues.description = { old: itemA.description, new: itemB.description };
                }

                if (modifiedFields.length > 0) {
                    results.push({ key, status: 'modified', oldItem: itemA, newItem: itemB, modifiedFields, diffValues });
                } else {
                    results.push({ key, status: 'unchanged', oldItem: itemA, newItem: itemB });
                }
            }
        });

        // Sort: added -> removed -> modified -> unchanged, then by Part Number
        return results.sort((a, b) => {
            const order = { added: 1, removed: 2, modified: 3, unchanged: 4 };
            if (order[a.status] !== order[b.status]) {
                return order[a.status] - order[b.status];
            }
            return a.key.localeCompare(b.key);
        });
    },

    getKey: (item) => {
        if (!item) return null;
        const key = item.partNo || item.mpn || item.atjPartNo || '';
        return key.trim().toLowerCase();
    }
};
