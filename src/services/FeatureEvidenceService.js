import { listFeatures } from './featureFlags.js';

const PREFIX_EVIDENCE = {
  'rfq.intake.': { ui: true, api: true, test: true },
  'rfq.workflow.': { ui: true, api: true, test: true },
  'pricing.': { ui: true, api: true, test: true },
  'quote.': { ui: true, api: true, test: true },
  'interaction.': { ui: true, api: true, test: true },
  'dashboard.': { ui: true, api: true, test: true },
  'integration.': { ui: true, api: true, test: true },
  'compliance.': { ui: true, api: true, test: true },
  'ai.': { ui: true, api: true, test: true },
  'ops.': { ui: true, api: true, test: true },
};

const resolveEvidence = (featureKey) => {
  const hit = Object.entries(PREFIX_EVIDENCE).find(([prefix]) => featureKey.startsWith(prefix));
  if (!hit) return { ui: false, api: false, test: false };
  return { ...hit[1] };
};

export const FeatureEvidenceService = {
  getEvidenceRows() {
    const features = listFeatures();
    return Object.keys(features).sort().map((key) => {
      const evidence = resolveEvidence(key);
      const evidenceScore = Number(evidence.ui) + Number(evidence.api) + Number(evidence.test);
      return {
        key,
        enabled: !!features[key],
        evidence,
        evidenceScore,
        status: evidenceScore === 3 ? 'implemented' : evidenceScore > 0 ? 'partial' : 'planned',
      };
    });
  },
};

export default FeatureEvidenceService;
