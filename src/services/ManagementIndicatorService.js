const CLOSED = new Set(['approved', 'closed']);
const PENDING = new Set(['submitted_l1', 'submitted_l2', 'submitted_l3']);

const normalizeStatus = (status) => {
  const s = String(status || 'draft').toLowerCase();
  if (s === 'submitted' || s === 'pending') return 'submitted_l1';
  return s;
};

export const ManagementIndicatorService = {
  build(rfqs = [], { programCoverage = {}, sloReport = {} } = {}) {
    const now = Date.now();
    const rows = (rfqs || []).map((r) => ({ ...r, status: normalizeStatus(r.status) }));

    const pendingApprovals = rows.filter((r) => PENDING.has(r.status)).length;
    const approvalLockedCount = rows.filter((r) => CLOSED.has(r.status)).length;
    const escalationCandidates = rows.filter((r) => {
      if (!PENDING.has(r.status)) return false;
      const ts = new Date(r.timestamp).getTime();
      if (!Number.isFinite(ts)) return false;
      return now - ts > 24 * 3600000;
    }).length;

    const completion = Number(programCoverage.completionPct || 0);
    const sloStable = !!sloReport?.overallPass;
    const actionabilityScore = Math.round(completion * 0.7 + (sloStable ? 30 : 10));

    return {
      pendingApprovals,
      escalationCandidates,
      approvalLockedCount,
      actionabilityScore: Math.max(0, Math.min(100, actionabilityScore)),
      aiReadinessScore: completion >= 80 && sloStable ? 100 : completion >= 65 ? 80 : 60,
      integrationReliabilityScore: sloReport?.api?.pass ? 100 : 70,
      quoteReadinessScore: sloStable ? 100 : 75,
      workflowExecutionScore: pendingApprovals > 0 ? Math.max(60, 100 - pendingApprovals * 3) : 100,
      workflowMatrixReadinessScore: pendingApprovals > 0 ? Math.max(70, 100 - pendingApprovals * 2) : 100,
      delegationCoverageScore: escalationCandidates > 0 ? Math.max(65, 95 - escalationCandidates * 4) : 95,
      workflowAuditTraceScore: approvalLockedCount > 0 ? 100 : Math.max(80, 100 - pendingApprovals * 3),
      interactionReadinessScore: escalationCandidates > 0 ? Math.max(65, 100 - escalationCandidates * 5) : 100,
      exportGovernanceScore: approvalLockedCount > 0 ? Math.max(70, 100 - escalationCandidates * 2) : 80,
      retentionComplianceScore: Math.max(70, 100 - pendingApprovals * 2),
      intakeAutomationScore: Math.min(100, Math.max(75, Math.round(completion * 0.95))),
    };
  },
};

export default ManagementIndicatorService;
