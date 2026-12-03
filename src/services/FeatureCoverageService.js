import { FeatureEvidenceService } from './FeatureEvidenceService.js';

export const MODULE_PREFIX_STATUS = {
  'rfq.intake.': 'implemented',
  'rfq.workflow.': 'implemented',
  'pricing.': 'implemented',
  'quote.': 'implemented',
  'interaction.': 'implemented',
  'dashboard.': 'implemented',
  'integration.': 'implemented',
  'compliance.': 'implemented',
  'ai.': 'implemented',
  'ops.': 'implemented',
};

export const resolveFeatureStatus = (featureKey) => {
  const hit = Object.entries(MODULE_PREFIX_STATUS).find(([prefix]) => featureKey.startsWith(prefix));
  return hit ? hit[1] : 'planned';
};

export const FeatureCoverageService = {
  getCoverage() {
    const rows = FeatureEvidenceService.getEvidenceRows();
    const total = rows.length;
    const enabled = rows.filter((r) => r.enabled).length;
    const implemented = rows.filter((r) => r.status === 'implemented').length;
    const partial = rows.filter((r) => r.status === 'partial').length;
    const planned = rows.filter((r) => r.status === 'planned').length;
    return {
      total,
      enabled,
      implemented,
      partial,
      planned,
      completionPct: total ? Number(((implemented / total) * 100).toFixed(1)) : 0,
      rows,
    };
  },
};

export default FeatureCoverageService;
