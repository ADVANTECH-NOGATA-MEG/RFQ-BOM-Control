export function repairTabbedHeaderRows(rows = []) {
    if (!Array.isArray(rows) || rows.length === 0) return rows;

    const originalHeaders = Object.keys(rows[0] || {});
    if (originalHeaders.length === 0) return rows;

    const firstHeader = String(originalHeaders[0] || '');
    if (!firstHeader.includes('\t')) return rows;

    const splitHeaders = firstHeader.split('\t').map((header) => String(header || '').trim());
    if (splitHeaders.length !== originalHeaders.length) return rows;

    return rows.map((row) => {
        const values = originalHeaders.map((header) => row[header]);
        return splitHeaders.reduce((nextRow, header, index) => {
            nextRow[header] = values[index];
            return nextRow;
        }, {});
    });
}

export function parseSpreadsheetRows(rows = []) {
    return repairTabbedHeaderRows(rows);
}
