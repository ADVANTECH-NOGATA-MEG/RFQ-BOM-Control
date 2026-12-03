import { StorageService } from './StorageService';

const REQUIRED_FIELDS = ['customer', 'partNo', 'quantity', 'dueDate', 'currency'];

const normalizeText = (value) => String(value || '').trim().toLowerCase();

const parseDate = (value) => {
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : null;
};

export const RFQIntakeService = {
  requiredFields: REQUIRED_FIELDS,

  validateRequiredFields(payload = {}) {
    const missing = REQUIRED_FIELDS.filter((field) => {
      const value = payload[field];
      if (value === 0) return false;
      return value === undefined || value === null || String(value).trim() === '';
    });
    return {
      valid: missing.length === 0,
      missing,
    };
  },

  async generateNextRfqId() {
    return StorageService.getNextId();
  },

  async detectDuplicate(payload = {}, sourceRows = null) {
    const rows = Array.isArray(sourceRows) ? sourceRows : await StorageService.getRFQs();
    const targetCustomer = normalizeText(payload.customer);
    const targetPartNo = normalizeText(payload.partNo || payload.bomPartNo);
    const targetDue = parseDate(payload.dueDate);

    const matches = rows.filter((row) => {
      const customer = normalizeText(row.customer || row.customerName || row.createdBy);
      const partNo = normalizeText(row.partNo || row.bomPartNo);
      const due = parseDate(row.dueDate || row.requestedDate || row.timestamp);
      const sameCustomer = targetCustomer && customer && targetCustomer === customer;
      const samePartNo = targetPartNo && partNo && targetPartNo === partNo;
      const dueCloseEnough = targetDue && due ? Math.abs(targetDue - due) <= 7 * 86400000 : false;
      return sameCustomer && samePartNo && dueCloseEnough;
    });

    return {
      isDuplicate: matches.length > 0,
      matches,
    };
  },

  computeSlaDeadline(createdAt = new Date(), hours = 24) {
    const base = createdAt instanceof Date ? createdAt.getTime() : new Date(createdAt).getTime();
    return new Date(base + hours * 3600000).toISOString();
  },

  getPriorityTag(payload = {}) {
    if (payload.urgent === true || Number(payload.quantity || 0) >= 10000) return 'high';
    if (Number(payload.quantity || 0) >= 1000) return 'medium';
    return 'normal';
  },
};

export default RFQIntakeService;
