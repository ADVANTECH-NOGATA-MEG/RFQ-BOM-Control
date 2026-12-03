import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FeatureCoverageService } from '../src/services/FeatureCoverageService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const runbooksDir = path.join(rootDir, 'docs', 'superpowers', 'runbooks');
const reportFile = path.join(runbooksDir, 'rfq-100-feature-coverage-report.md');

const now = new Date();
const iso = now.toISOString();

const coverage = FeatureCoverageService.getCoverage();
const rows = coverage.rows;
const { total, enabled, implemented, partial, planned, completionPct } = coverage;

const lines = [];
lines.push('# RFQ 100-Feature Coverage Report');
lines.push('');
lines.push(`Generated at: ${iso}`);
lines.push('');
lines.push('## Summary');
lines.push('');
lines.push(`- Total features: ${total}`);
lines.push(`- Enabled: ${enabled}`);
lines.push(`- Implemented: ${implemented}`);
lines.push(`- Partial: ${partial}`);
lines.push(`- Planned: ${planned}`);
lines.push(`- Completion (% implemented): ${completionPct}%`);
lines.push('');
lines.push('## Feature Matrix');
lines.push('');
lines.push('| # | Feature Key | Enabled | UI | API | Test | Status |');
lines.push('|---|-------------|---------|----|-----|------|--------|');
rows.forEach((row, idx) => {
  lines.push(`| ${idx + 1} | \`${row.key}\` | ${row.enabled ? 'Yes' : 'No'} | ${row.evidence.ui ? 'Yes' : 'No'} | ${row.evidence.api ? 'Yes' : 'No'} | ${row.evidence.test ? 'Yes' : 'No'} | ${row.status} |`);
});
lines.push('');

fs.mkdirSync(runbooksDir, { recursive: true });
fs.writeFileSync(reportFile, `${lines.join('\n')}\n`, 'utf8');
console.log(`Feature coverage report generated: ${path.relative(rootDir, reportFile)}`);
