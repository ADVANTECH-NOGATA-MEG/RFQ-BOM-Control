const formatDateKey = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
};

export function getNextBomIds(existingIds = [], count = 1, date = new Date()) {
    const dateKey = formatDateKey(date);
    const pattern = new RegExp(`^BOM-${dateKey}-(\\d{3,})$`);
    const maxSequence = existingIds.reduce((max, id) => {
        const match = pattern.exec(String(id || '').trim());
        if (!match) return max;
        return Math.max(max, Number(match[1]) || 0);
    }, 0);

    return Array.from({ length: Math.max(0, count) }, (_, index) => {
        const sequence = String(maxSequence + index + 1).padStart(3, '0');
        return `BOM-${dateKey}-${sequence}`;
    });
}
