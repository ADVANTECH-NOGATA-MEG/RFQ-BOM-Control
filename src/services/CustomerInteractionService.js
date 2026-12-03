const toIso = (value = new Date()) => new Date(value).toISOString();

export const CustomerInteractionService = {
  createEvent(type, payload = {}) {
    return {
      id: `evt_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      type,
      createdAt: toIso(),
      payload,
    };
  },

  addEvent(ledger = [], type, payload = {}) {
    return [...ledger, this.createEvent(type, payload)];
  },

  buildCounterOffer({ quoteId, version, amount, currency = 'USD', note = '' } = {}) {
    return this.createEvent('counter_offer', {
      quoteId,
      version,
      amount: Number(amount || 0),
      currency,
      note,
    });
  },

  scheduleFollowUps(baseDate = new Date(), offsetsDays = [3, 7, 14]) {
    const base = new Date(baseDate).getTime();
    return offsetsDays.map((days) => ({
      days,
      dueAt: new Date(base + days * 86400000).toISOString(),
      status: 'pending',
    }));
  },

  buildNextBestAction({ isOpened = false, hasCounterOffer = false, isOverdue = false } = {}) {
    if (isOverdue) return { code: 'ESCALATE', label: 'Escalate overdue RFQ' };
    if (hasCounterOffer) return { code: 'REVIEW_COUNTER', label: 'Review counter-offer and re-quote' };
    if (!isOpened) return { code: 'FOLLOW_UP', label: 'Send follow-up reminder' };
    return { code: 'NEGOTIATE', label: 'Proceed to negotiation call' };
  },
};

export default CustomerInteractionService;
