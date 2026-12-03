export const SUBFEATURE_TABS = [
  { key: 'intake', label: 'Intake' },
  { key: 'pricing', label: 'Pricing' },
  { key: 'approval', label: 'Approval' },
  { key: 'versioning', label: 'Versioning' },
  { key: 'integration', label: 'Integration' },
  { key: 'followup', label: 'Follow-up' },
  { key: 'ai', label: 'AI & Productivity' },
  { key: 'risk', label: 'Risk & Compliance' },
];

export const SUBFEATURE_ACTIONS = {
  intake: [
    { key: 'intake.validation', label: 'Run Intake Validation' },
    { key: 'intake.duplicate', label: 'Detect Duplicate' },
    { key: 'intake.emailParse', label: 'Email Parser' },
    { key: 'intake.attachmentVault', label: 'Attachment Vault' },
    { key: 'intake.batchImport', label: 'Batch Import Simulate' },
  ],
  pricing: [
    { key: 'pricing.simulate', label: 'Simulate Pricing' },
    { key: 'pricing.targetPrice', label: 'Suggest Target Price' },
    { key: 'pricing.nreCalculate', label: 'NRE Calculator' },
    { key: 'pricing.moqTier', label: 'MOQ Tier Rules' },
    { key: 'pricing.riskCoefficient', label: 'Risk Coefficient' },
  ],
  approval: [
    { key: 'approval.transition', label: 'Check Approval Transition' },
    { key: 'approval.escalation', label: 'Check Escalation' },
    { key: 'approval.matrix', label: 'Preview Approval Matrix' },
    { key: 'approval.delegate', label: 'Delegate Approval' },
    { key: 'approval.auditTrail', label: 'Append Audit Trail' },
  ],
  versioning: [
    { key: 'quote.versionDiff', label: 'Quote Version Diff' },
    { key: 'quote.preview', label: 'Quote Preview' },
    { key: 'quote.validityCheck', label: 'Validity Check' },
    { key: 'quote.approvalLock', label: 'Approval Lock Check' },
    { key: 'quote.watermark', label: 'Secure Export Watermark' },
    { key: 'quote.retentionPolicy', label: 'Retention Policy Check' },
    { key: 'quote.customerViewRules', label: 'Customer View Rules' },
  ],
  integration: [
    { key: 'integration.drySync', label: 'Integration Dry Sync' },
    { key: 'integration.crmSync', label: 'CRM Sync' },
    { key: 'integration.erpSync', label: 'ERP Sync' },
    { key: 'integration.quoteToSo', label: 'Quote to SO' },
    { key: 'integration.biExport', label: 'BI Export' },
  ],
  followup: [
    { key: 'interaction.event', label: 'Interaction Event' },
    { key: 'followup.nextBestAction', label: 'Next Best Action' },
    { key: 'followup.schedule', label: 'Follow-up Schedule' },
    { key: 'interaction.counterOffer', label: 'Counter Offer' },
    { key: 'interaction.trackOpenClick', label: 'Track Open/Click' },
  ],
  ai: [
    { key: 'ai.quoteDraft', label: 'AI Quote Draft' },
    { key: 'ai.anomalyDetect', label: 'AI Anomaly Detect' },
    { key: 'ai.autoSummary', label: 'AI Auto Summary' },
    { key: 'ai.quickApproval', label: 'Mobile Quick Approval' },
  ],
  risk: [
    { key: 'compliance.check', label: 'Check Compliance' },
    { key: 'risk.mutationGuard', label: 'Mutation Guard Check' },
    { key: 'risk.controlReport', label: 'Internal Control Report' },
    { key: 'ops.snapshot', label: 'Ops Snapshot' },
    { key: 'ops.e2eTimeline', label: 'Ops E2E Timeline' },
    { key: 'ops.retryCompensation', label: 'Retry Compensation Check' },
    { key: 'ops.uatSandbox', label: 'UAT Sandbox Status' },
    { key: 'ops.triggerBackup', label: 'Trigger Backup' },
    { key: 'ops.retryProbe', label: 'Ops Retry Probe' },
  ],
};

export const SUBFEATURE_ACTION_CATALOG = Object.entries(SUBFEATURE_ACTIONS).flatMap(([tabKey, actions]) => {
  const tabLabel = SUBFEATURE_TABS.find((t) => t.key === tabKey)?.label || tabKey;
  return actions.map((action) => ({ tabKey, tabLabel, ...action }));
});

export const getSubfeatureActionCount = () => SUBFEATURE_ACTION_CATALOG.length;

