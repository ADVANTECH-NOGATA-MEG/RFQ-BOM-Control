import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const runbooksDir = path.join(rootDir, 'docs', 'superpowers', 'runbooks');
const reportFile = path.join(runbooksDir, 'rfq-slo-probe-report.md');

const HOST = process.env.RFQ_API_HOST || '127.0.0.1';
const PORT = Number(process.env.RFQ_API_PORT || 3000);
const BASE = `http://${HOST}:${PORT}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const percentile = (arr, p) => {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
};

const ms = async (fn) => {
  const t0 = performance.now();
  await fn();
  return performance.now() - t0;
};

const waitForHealth = async (timeoutMs = 15000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch {
      // retry
    }
    await sleep(250);
  }
  return false;
};

const probeEndpoint = async (url, runs = 30) => {
  const samples = [];
  for (let i = 0; i < runs; i += 1) {
    const elapsed = await ms(async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url} ${res.status}`);
      await res.text();
    });
    samples.push(Number(elapsed.toFixed(2)));
    await sleep(20);
  }
  return {
    runs,
    p50: percentile(samples, 50),
    p95: percentile(samples, 95),
    max: Math.max(...samples),
    samples,
  };
};

const format = (n) => (n === null || n === undefined ? 'N/A' : Number(n).toFixed(2));

const main = async () => {
  let server = null;
  let startedByProbe = false;
  let bootLog = '';

  const alreadyHealthy = await waitForHealth(1200);
  if (!alreadyHealthy) {
    server = spawn('node', ['server/index.mjs'], {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, HOST, PORT: String(PORT) },
    });
    startedByProbe = true;
    server.stdout.on('data', (d) => { bootLog += d.toString(); });
    server.stderr.on('data', (d) => { bootLog += d.toString(); });
  }

  const healthy = await waitForHealth();
  if (!healthy) {
    if (startedByProbe && server) server.kill('SIGTERM');
    const tail = bootLog.split('\n').filter(Boolean).slice(-25);
    const lines = [];
    lines.push('# RFQ API SLO Probe Report');
    lines.push('');
    lines.push(`Generated at: ${new Date().toISOString()}`);
    lines.push(`Host: ${HOST}:${PORT}`);
    lines.push(`Server source: ${startedByProbe ? 'spawned by probe' : 'pre-existing running API'}`);
    lines.push('');
    lines.push('## Result');
    lines.push('');
    lines.push('- Overall: INCONCLUSIVE');
    lines.push('- Reason: local API endpoint unreachable from current execution environment');
    lines.push('- Action: run `npm run report:slo:probe` on a host shell with localhost access');
    lines.push('');
    lines.push('## Boot Log (last 25 lines)');
    lines.push('');
    if (!tail.length) {
      lines.push('_No boot log captured_');
    } else {
      lines.push('```text');
      lines.push(...tail);
      lines.push('```');
    }
    fs.mkdirSync(runbooksDir, { recursive: true });
    fs.writeFileSync(reportFile, `${lines.join('\n')}\n`, 'utf8');
    console.log(`SLO probe report generated: ${path.relative(rootDir, reportFile)} (INCONCLUSIVE)`);
    return;
  }

  const healthProbe = await probeEndpoint(`${BASE}/api/health`, 30);
  const rfqProbe = await probeEndpoint(`${BASE}/api/rfqs`, 30);
  const opsProbe = await probeEndpoint(`${BASE}/api/ops/health-snapshot`, 30);

  if (startedByProbe && server) server.kill('SIGTERM');

  const worstP95 = Math.max(healthProbe.p95 ?? 0, rfqProbe.p95 ?? 0, opsProbe.p95 ?? 0);
  const pass = worstP95 <= 500;

  const lines = [];
  lines.push('# RFQ API SLO Probe Report');
  lines.push('');
  lines.push(`Generated at: ${new Date().toISOString()}`);
  lines.push(`Host: ${HOST}:${PORT}`);
  lines.push(`Server source: ${startedByProbe ? 'spawned by probe' : 'pre-existing running API'}`);
  lines.push('');
  lines.push('## Acceptance Target');
  lines.push('');
  lines.push('- API P95 <= 500ms');
  lines.push('');
  lines.push('## Result');
  lines.push('');
  lines.push(`- Overall: ${pass ? 'PASS' : 'FAIL'}`);
  lines.push(`- Worst P95: ${format(worstP95)} ms`);
  lines.push('');
  lines.push('## Endpoint Probes');
  lines.push('');
  lines.push('| Endpoint | Runs | P50(ms) | P95(ms) | Max(ms) | PASS |');
  lines.push('|----------|------|---------|---------|---------|------|');
  for (const [endpoint, probe] of [
    ['/api/health', healthProbe],
    ['/api/rfqs', rfqProbe],
    ['/api/ops/health-snapshot', opsProbe],
  ]) {
    lines.push(`| \`${endpoint}\` | ${probe.runs} | ${format(probe.p50)} | ${format(probe.p95)} | ${format(probe.max)} | ${(probe.p95 ?? Infinity) <= 500 ? 'Yes' : 'No'} |`);
  }
  lines.push('');
  lines.push('## Boot Log (last 20 lines)');
  lines.push('');
  const bootTail = bootLog.split('\n').filter(Boolean).slice(-20);
  if (!bootTail.length) {
    lines.push('_No boot log captured_');
  } else {
    lines.push('```text');
    lines.push(...bootTail);
    lines.push('```');
  }

  fs.mkdirSync(runbooksDir, { recursive: true });
  fs.writeFileSync(reportFile, `${lines.join('\n')}\n`, 'utf8');
  console.log(`SLO probe report generated: ${path.relative(rootDir, reportFile)}`);
};

main();
