const FEATURES = {
  // 1-10 RFQ Intake
  'rfq.intake.wizard': true,
  'rfq.intake.batchImport': true,
  'rfq.intake.emailParser': true,
  'rfq.intake.attachmentVault': true,
  'rfq.intake.requiredFieldValidation': true,
  'rfq.intake.autoId': true,
  'rfq.intake.masterDataAutofill': true,
  'rfq.intake.duplicateDetection': true,
  'rfq.intake.priorityTagging': true,
  'rfq.intake.slaCountdown': true,

  // 11-20 Workflow
  'rfq.workflow.statusStateMachine': true,
  'rfq.workflow.roleActionGate': true,
  'rfq.workflow.ownerAssignment': true,
  'rfq.workflow.slaReminder': true,
  'rfq.workflow.escalation': true,
  'rfq.workflow.dynamicApprovalMatrix': true,
  'rfq.workflow.delegateApproval': true,
  'rfq.workflow.unifiedWorkQueue': true,
  'rfq.workflow.threadMentions': true,
  'rfq.workflow.auditTrail': true,

  // 21-35 Costing & Pricing
  'pricing.costModelBreakdown': true,
  'pricing.bomCostExpansion': true,
  'pricing.fxSnapshotLock': true,
  'pricing.marginFloor': true,
  'pricing.discountAuthority': true,
  'pricing.targetPriceSuggestion': true,
  'pricing.historicalBenchmark': true,
  'pricing.competitorComparison': true,
  'pricing.nreCalculator': true,
  'pricing.moqTierRules': true,
  'pricing.rushSurcharge': true,
  'pricing.riskCoefficient': true,
  'pricing.leadtimeRiskPremium': true,
  'pricing.multiOptionBuilder': true,
  'pricing.simulationSandbox': true,

  // 36-45 Quote Generation
  'quote.templateManager': true,
  'quote.legalTermTemplate': true,
  'quote.versioningEngine': true,
  'quote.versionDiff': true,
  'quote.exportPdfXlsx': true,
  'quote.brandCover': true,
  'quote.customerViewRules': true,
  'quote.validityPolicy': true,
  'quote.cloneFlow': true,
  'quote.approvalLockBeforeSend': true,

  // 46-55 Customer Interaction
  'interaction.sendCenter': true,
  'interaction.openClickTracking': true,
  'interaction.customerPortalReply': true,
  'interaction.counterOfferLedger': true,
  'interaction.followupAutomation': true,
  'interaction.embeddedFaq': true,
  'interaction.attachmentExpiryReminder': true,
  'interaction.feedbackCapture': true,
  'interaction.disputeWorkflow': true,
  'interaction.nextBestAction': true,

  // 56-65 Analytics
  'dashboard.funnelAnalytics': true,
  'dashboard.turnaroundAnalytics': true,
  'dashboard.winLossReasonAnalytics': true,
  'dashboard.discountMarginTrend': true,
  'dashboard.teamRegionPerformance': true,
  'dashboard.overdueHotspotMap': true,
  'dashboard.firstShotHitRate': true,
  'dashboard.quoteDealVariance': true,
  'dashboard.customerSensitivitySegment': true,
  'dashboard.quarterlyPricingReport': true,

  // 66-75 Integration
  'integration.crmSync': true,
  'integration.erpSync': true,
  'integration.plmPdmSync': true,
  'integration.quoteToSo': true,
  'integration.contractLinkage': true,
  'integration.esign': true,
  'integration.ssoAd': true,
  'integration.webhookBus': true,
  'integration.biExport': true,
  'integration.mailServerSync': true,

  // 76-85 Governance/Compliance
  'compliance.fieldLevelAcl': true,
  'compliance.immutableLockPostApproval': true,
  'compliance.subFloorSecondApproval': true,
  'compliance.legalChangeReview': true,
  'compliance.sensitiveCustomerList': true,
  'compliance.dataRetentionPolicy': true,
  'compliance.secureExportWatermark': true,
  'compliance.highRiskAnomalyAlert': true,
  'compliance.internalControlReport': true,
  'compliance.changeReasonMandatory': true,

  // 86-95 AI/Productivity
  'ai.quoteDraftGenerator': true,
  'ai.legalTermAssistant': true,
  'ai.anomalyDetector': true,
  'ai.semanticSearch': true,
  'ai.similarRfqRecommendation': true,
  'ai.nextTaskAutomation': true,
  'ai.autoSummary': true,
  'ai.mobileQuickApproval': true,
  'ai.bulkActionShortcut': true,
  'ai.personalizedActionHome': true,

  // 96-100 Ops/Reliability
  'ops.healthMonitoring': true,
  'ops.retryCompensation': true,
  'ops.e2eTimeline': true,
  'ops.backupRestoreHardening': true,
  'ops.uatSandboxChannel': true,
};

export const isFeatureEnabled = (key) => !!FEATURES[key];

export const getFeatureGroupStatus = (prefix) => {
  const keys = Object.keys(FEATURES).filter((k) => k.startsWith(prefix));
  const enabled = keys.reduce((acc, key) => acc + (FEATURES[key] ? 1 : 0), 0);
  return { total: keys.length, enabled };
};

export const listFeatures = () => ({ ...FEATURES });

export default FEATURES;
