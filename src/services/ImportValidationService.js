export const ImportValidationService = {
  dryRun(rows = []) {
    const errors = [];
    const validRows = [];

    rows.forEach((row, index) => {
      const rowErrors = [];
      const partNo = String(row?.partNo || '').trim();
      const qty = Number(row?.qty);

      if (!partNo) rowErrors.push('partNo is required');
      if (!Number.isFinite(qty) || qty <= 0) rowErrors.push('qty must be greater than 0');

      if (rowErrors.length > 0) {
        errors.push({
          rowIndex: index,
          rowNumber: index + 1,
          errors: rowErrors,
        });
      } else {
        validRows.push(row);
      }
    });

    return {
      isValid: errors.length === 0,
      errorCount: errors.length,
      errors,
      validRows,
    };
  },
};
