/**
 * ColumnMapper — Shared intelligent column-mapping utility.
 *
 * Provides fuzzy/alias-based matching of uploaded file headers to known
 * system fields, with confidence scoring and user-facing suggestions.
 */

// ─── Known field definitions ─────────────────────────
// Each field: { key, label, aliases (normalised) }

const MATERIAL_FIELDS = [
    { key: 'mpn', label: 'MPN (廠商料號)', aliases: ['mpn', '廠商料號', 'manufacturerpartnumber', 'mfgpn', 'mfrpn', '製品atj品番', 'mfgpartnumber', 'manufacturerpn', 'vendorpn'] },
    { key: 'atjPartNo', label: 'ATJ Part No (ATJ料號)', aliases: ['atjpartno', 'atjpn', 'atj料號', '構成品atj品番', '構成品atj料號', '親品目atj品番', 'atjpartnumber'] },
    { key: 'productAtj', label: '製品ATJ料號', aliases: ['製品atj料番', '製品atj料號', 'productatj', '製品atj品番', '製品atj'] },
    { key: 'parentAtj', label: '親品目ATJ料號', aliases: ['親品目atj料號', '親品目atj料番', 'parentatj', '親品目atj品番', '親品目atj'] },
    { key: 'description', label: 'Description (品名)', aliases: ['品目内容', '品目內容', '品名', 'description', 'desc', '構成品品目内容', '製品品目内容', '親品目内容', '構成品目内容', '構成品名稱', '製品名稱', '親品目名稱', '親品目內容', 'name', 'itemname', 'productname'] },
    { key: 'partNo', label: 'Part Number (料號)', aliases: ['partnumber', 'partno', 'pn', '料號', 'part#', 'partnum', 'itemno', 'itemnumber', 'sku'] },
    { key: 'currentPrice', label: 'Price (單價)', aliases: ['unitprice', 'price', '單價', '単価', '价格', '価格', '價格', '価額', '金額', '金额', 'currentprice', 'amount', 'cost', 'unitcost'] },
    { key: 'currency', label: 'Currency (幣別)', aliases: ['currency', '幣別', '通貨', '貨幣', '货币', 'ccy', 'curr'] },
    { key: 'unit', label: 'Unit (單位)', aliases: ['unit', '單位', 'uom', 'unitofmeasure'] },
    { key: 'category', label: 'Category (分類)', aliases: ['category', '分類', '類別', 'cat', 'type'] },
    { key: 'vendor', label: 'Vendor (廠商)', aliases: ['vendor', '廠商', 'supplier', 'vendorname', 'suppliername', '供應商'] },
    { key: 'vendorCode', label: 'Vendor Code (廠商代碼)', aliases: ['vendorcode', '廠商代碼', '廠商編號', 'suppliercode'] },
    { key: 'specs', label: 'Specs (規格)', aliases: ['specs', '規格', 'specification', 'spec'] },
    { key: 'level', label: 'BOM Level (階層)', aliases: ['level', '階層', 'bomlevel', '構成品品目level', 'lvl'] },
];

const BOM_FIELDS = [
    { key: 'level', label: 'Level (階層)', aliases: ['level', '階層', 'bomlevel', '構成品品目level', 'lvl'] },
    { key: 'partNo', label: 'ATJ Part No', aliases: ['atjpn', 'atjpartno', 'atj料號', 'partnumber', 'partno', 'pn', '料號', '構成品atj品番', '構成品atj料號', 'part#'] },
    { key: 'mpn', label: 'MPN (廠商料號)', aliases: ['mpn', '廠商料號', 'mfgpn', 'mfrpn', 'manufacturerpartnumber'] },
    { key: 'description', label: 'Description (品名)', aliases: ['description', 'desc', '品名', '品目内容', '品目內容', '構成品品目内容', '構成品目内容', 'name'] },
    { key: 'qty', label: 'Quantity (數量)', aliases: ['quantity', 'qty', '數量', '組み立て品当たり数量', '組み立て品當たり數量', 'count', 'amount'] },
    { key: 'unit', label: 'Unit (單位)', aliases: ['unit', '單位', 'uom'] },
    { key: 'remark', label: 'Remark (備註)', aliases: ['remark', '備註', 'note', 'notes', 'comment', 'memo'] },
    { key: 'unitPrice', label: 'Unit Price (單價)', aliases: ['unitprice', 'price', '單價', '価格', '單价', 'cost'] },
    { key: 'currency', label: 'Currency (幣別)', aliases: ['currency', '幣別', '通貨', '貨幣', 'ccy'] },
    { key: 'vendor', label: 'Vendor (廠商)', aliases: ['vendor', '廠商', 'supplier'] },
];

const BOM_BATCH_FIELDS = [
    { key: 'productPN', label: '製品ATJ品番', aliases: ['製品atj品番', '製品atj', '製品料號', '製品atj品', '製品', 'productatj', 'productpn'] },
    { key: 'productDesc', label: '製品品目内容', aliases: ['製品品目内容', '製品名稱', '製品内容', '製品品目內容', 'productdescription'] },
    { key: 'parentPN', label: '親品目ATJ品番', aliases: ['親品目atj品番', '親品目atj', '親品料號', '親品目atj品', '親品目', 'parentatj', 'parentpn'] },
    { key: 'parentDesc', label: '親品目内容', aliases: ['親品目内容', '親品目名稱', '親品目內容', 'parentdescription'] },
    { key: 'componentPN', label: '構成品ATJ品番', aliases: ['構成品atj品番', '構成品atj', '構成品料號', '構成品atj品', '構成品', 'componentatj', 'componentpn'] },
    { key: 'componentDesc', label: '構成品目内容', aliases: ['構成品目内容', '構成品名稱', '構成品内容', '構成品目內容', 'componentdescription', '構成品目'] },
    { key: 'qty', label: '組み立て品当たり数量', aliases: ['組み立て品当たり数量', '數量', 'qty', '組み立て品當たり數量', '組み立', 'quantity'] },
];

// ─── Normalisation ───────────────────────────────────

function normalize(header) {
    return header.toLowerCase().replace(/[\s_/.#-]+/g, '').trim();
}

// Simple Levenshtein distance for short strings
function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++)
        for (let j = 1; j <= n; j++)
            dp[i][j] = a[i - 1] === b[j - 1]
                ? dp[i - 1][j - 1]
                : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[m][n];
}

function scoreFieldByContent(fieldKey, values) {
    if (!Array.isArray(values) || values.length === 0) return 0;
    const nonEmpty = values
        .map(v => String(v ?? '').trim())
        .filter(v => v.length > 0);
    if (nonEmpty.length === 0) return 0;

    if (fieldKey === 'qty') {
        const valid = nonEmpty.filter(v => Number.isFinite(Number(v)) && Number(v) > 0).length;
        return valid / nonEmpty.length;
    }

    if (fieldKey === 'partNo') {
        const valid = nonEmpty.filter(v => /[a-z]/i.test(v) && /\d/.test(v)).length;
        return valid / nonEmpty.length;
    }

    return 0;
}

// ─── Core mapping logic ──────────────────────────────

/**
 * Map raw headers to known fields.
 *
 * @param {string[]} headers    — Raw column header names from file
 * @param {string}   fieldSet   — 'material' | 'bom' | 'bomBatch'
 * @param {object}   options    — Optional analyzer settings
 * @returns {{ mapping, suggestions, unmapped, fieldDefs }}
 *   mapping:     { [fieldKey]: headerIndex }
 *   suggestions: [{ headerIndex, headerName, suggestedField, confidence, distance }]
 *   unmapped:    [{ headerIndex, headerName }]   — headers not matched at all
 *   fieldDefs:   the field definitions used
 */
export function analyzeHeaders(headers, fieldSet = 'material', options = {}) {
    const { contentAware = false, sampleRows = [] } = options;
    const fields = fieldSet === 'bom' ? BOM_FIELDS
        : fieldSet === 'bomBatch' ? BOM_BATCH_FIELDS
            : MATERIAL_FIELDS;

    const mapping = {};        // fieldKey → headerIndex
    const suggestions = [];    // fuzzy matches for user review
    const unmapped = [];       // truly unknown headers
    const usedFields = new Set();

    const normalizedHeaders = headers.map(normalize);

    // Pass 1: Exact alias match
    normalizedHeaders.forEach((nh, idx) => {
        if (!nh) return;
        for (const field of fields) {
            if (usedFields.has(field.key)) continue;
            if (field.aliases.includes(nh)) {
                mapping[field.key] = idx;
                usedFields.add(field.key);
                return;
            }
        }
    });

    // Optional pass: infer common ambiguous columns from data shape.
    if (contentAware && Array.isArray(sampleRows) && sampleRows.length > 0) {
        const usedHeaderIndexes = new Set(Object.values(mapping));
        normalizedHeaders.forEach((nh, idx) => {
            if (!nh || usedHeaderIndexes.has(idx)) return;

            let bestField = null;
            let bestScore = 0;

            for (const field of fields) {
                if (usedFields.has(field.key)) continue;
                const columnName = headers[idx];
                const values = sampleRows.slice(0, 50).map(row => row?.[columnName]);
                const score = scoreFieldByContent(field.key, values);
                if (score > bestScore) {
                    bestScore = score;
                    bestField = field;
                }
            }

            if (bestField && bestScore >= 0.7) {
                mapping[bestField.key] = idx;
                usedFields.add(bestField.key);
                usedHeaderIndexes.add(idx);
            }
        });
    }

    // Pass 2: Substring / contains match
    normalizedHeaders.forEach((nh, idx) => {
        if (!nh || Object.values(mapping).includes(idx)) return;
        for (const field of fields) {
            if (usedFields.has(field.key)) continue;
            const hasSubstring = field.aliases.some(a =>
                (nh.length >= 3 && a.includes(nh)) || (a.length >= 3 && nh.includes(a))
            );
            if (hasSubstring) {
                suggestions.push({
                    headerIndex: idx,
                    headerName: headers[idx],
                    suggestedField: field.key,
                    suggestedLabel: field.label,
                    confidence: 'medium',
                    reason: 'Partial match detected'
                });
                return;
            }
        }
    });

    // Pass 3: Fuzzy (Levenshtein) for remaining unmatched headers
    normalizedHeaders.forEach((nh, idx) => {
        if (!nh || Object.values(mapping).includes(idx)) return;
        if (suggestions.some(s => s.headerIndex === idx)) return;

        let bestField = null;
        let bestDist = Infinity;
        for (const field of fields) {
            if (usedFields.has(field.key)) continue;
            for (const alias of field.aliases) {
                const dist = levenshtein(nh, alias);
                const maxLen = Math.max(nh.length, alias.length);
                // Only consider if distance is within 30% of the longer string
                if (dist < maxLen * 0.35 && dist < bestDist) {
                    bestDist = dist;
                    bestField = field;
                }
            }
        }

        if (bestField) {
            suggestions.push({
                headerIndex: idx,
                headerName: headers[idx],
                suggestedField: bestField.key,
                suggestedLabel: bestField.label,
                confidence: 'low',
                reason: `Similar to "${bestField.label}"`
            });
        } else {
            unmapped.push({ headerIndex: idx, headerName: headers[idx] });
        }
    });

    return { mapping, suggestions, unmapped, fieldDefs: fields };
}

/**
 * Apply confirmed suggestions to the mapping.
 * @param {object} currentMapping  — { fieldKey: headerIndex }
 * @param {Array}  accepted        — suggestion objects the user accepted
 * @returns {object} updated mapping
 */
export function applySuggestions(currentMapping, accepted) {
    const updated = { ...currentMapping };
    for (const s of accepted) {
        updated[s.suggestedField] = s.headerIndex;
    }
    return updated;
}

/**
 * Map a single data row using a confirmed mapping.
 * @param {object} row       — raw row object (key=header, value=cell)
 * @param {string[]} headers — original header array
 * @param {object} mapping   — { fieldKey: headerIndex }
 * @returns {object} mapped row
 */
export function mapRow(row, headers, mapping) {
    const result = {};
    for (const [fieldKey, headerIdx] of Object.entries(mapping)) {
        const headerName = headers[headerIdx];
        result[fieldKey] = row[headerName] ?? '';
    }
    return result;
}

/**
 * Quick auto-map: analyse + auto-accept all suggestions → return final mapping.
 * Used for backward compatibility when user doesn't need interactive review.
 */
export function autoMap(headers, fieldSet = 'material') {
    const { mapping, suggestions } = analyzeHeaders(headers, fieldSet);
    return applySuggestions(mapping, suggestions);
}

/**
 * Check if there are any suggestions or unmapped columns that warrant user review.
 */
export function needsReview(headers, fieldSet = 'material') {
    const { suggestions, unmapped } = analyzeHeaders(headers, fieldSet);
    return suggestions.length > 0 || unmapped.length > 0;
}

export { MATERIAL_FIELDS, BOM_FIELDS, BOM_BATCH_FIELDS };
