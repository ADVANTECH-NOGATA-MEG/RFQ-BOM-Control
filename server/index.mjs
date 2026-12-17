import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { PORT, HOST, WEB_DIR } from './config.mjs';
import { BackupService } from './backup/BackupService.mjs';
import { getRequestMetricsSummary, requestMetricsMiddleware } from './middleware/requestMetrics.mjs';
import bomsRouter from './routes/boms.mjs';
import rfqsRouter from './routes/rfqs.mjs';
import materialsRouter from './routes/materials.mjs';
import usersRouter from './routes/users.mjs';
import rolesRouter from './routes/roles.mjs';
import auditRouter from './routes/audit.mjs';
import rfqIntakeRouter from './routes/rfqIntake.mjs';
import pricingRouter from './routes/pricing.mjs';
import customerInteractionsRouter from './routes/customerInteractions.mjs';
import complianceRouter from './routes/compliance.mjs';
import opsRouter from './routes/ops.mjs';
import integrationRouter from './routes/integration.mjs';
import quoteRouter from './routes/quote.mjs';
import analyticsRouter from './routes/analytics.mjs';
import workflowRouter from './routes/workflow.mjs';
import { SseBroadcaster } from './sse/SseBroadcaster.mjs';
import { LruCache } from './cache/LruCache.mjs';

// Last line of defence: a stray rejection or exception in background work
// (timers, cron, streams) must be logged, not take the whole API down.
process.on('unhandledRejection', (reason) => {
  console.error('[rfq-api] unhandledRejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[rfq-api] uncaughtException:', err);
});

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(requestMetricsMiddleware);
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});
app.options('/{*path}', (_req, res) => res.sendStatus(204));

app.get('/api/health', (_req, res) => {
  res.json({
    data: {
      ok: true,
      service: 'rfq-api',
      ts: new Date().toISOString(),
      latency: getRequestMetricsSummary(),
    },
    error: null
  });
});

app.get('/api/backup/status', (_req, res) => {
  res.json({ data: BackupService.getStatus(), error: null });
});

app.post('/api/backup/trigger', async (_req, res) => {
  try {
    const result = await BackupService.triggerManual();
    res.json({ data: result, error: null });
  } catch (e) {
    res.status(500).json({ data: null, error: e.message });
  }
});

app.post('/api/backup/enabled', (req, res) => {
  const { enabled } = req.body;
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ data: null, error: 'enabled must be a boolean' });
  }
  BackupService.setEnabled(enabled);
  res.json({ data: BackupService.getStatus(), error: null });
});

app.get('/api/backup/list', async (_req, res) => {
  try {
    const list = await BackupService.listBackups();
    res.json({ data: list, error: null });
  } catch (e) {
    res.status(500).json({ data: null, error: e.message });
  }
});

app.post('/api/backup/restore', async (req, res) => {
  const { name } = req.body;
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ data: null, error: 'name is required' });
  }
  try {
    // pre-restore snapshot (best-effort — doesn't fail the restore if backup is disabled)
    const preSnap = await BackupService.triggerManual().catch(() => null);
    const result = await BackupService.restoreFromBackup(name);
    // Route-level caches still hold the pre-restore rows.
    LruCache.clearAll();
    res.json({
      data: { ...result, preRestoreAt: preSnap?.at || null },
      error: null
    });
  } catch (e) {
    const status = e.message === 'Invalid backup name' ? 400 : 500;
    res.status(status).json({ data: null, error: e.message });
  }
});

app.get('/api/events', (req, res) => {
  SseBroadcaster.connect(req, res);
});

app.get('/api/events/status', (_req, res) => {
  res.json({ data: { clients: SseBroadcaster.clientCount }, error: null });
});

app.use('/api/boms', bomsRouter);
app.use('/api/rfqs', rfqsRouter);
app.use('/api/materials', materialsRouter);
app.use('/api/users', usersRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/audit', auditRouter);
app.use('/api/rfq-intake', rfqIntakeRouter);
app.use('/api/pricing', pricingRouter);
app.use('/api/customer-interactions', customerInteractionsRouter);
app.use('/api/compliance', complianceRouter);
app.use('/api/ops', opsRouter);
app.use('/api/integration', integrationRouter);
app.use('/api/quote', quoteRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/workflow', workflowRouter);

// Legacy BOM paths (keeps existing Electron builds working)
app.use('/boms', bomsRouter);

// Serve the built frontend (HashRouter, so no SPA fallback is needed).
if (existsSync(path.join(WEB_DIR, 'index.html'))) {
  app.use(express.static(WEB_DIR));
  console.log(`[rfq-api] serving frontend from ${WEB_DIR}`);
}

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// Central error handler: malformed JSON, SQLite errors, etc. become JSON responses.
app.use((err, _req, res, _next) => {
  if (res.headersSent) return res.destroy();
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  if (status >= 500) console.error('[rfq-api] request failed:', err);
  res.status(status).json({ data: null, error: status >= 500 ? 'Internal server error' : (err.message || 'Bad request') });
});

const server = app.listen(PORT, HOST, async (err) => {
  // Express 5 passes a listen failure (e.g. EADDRINUSE) to this callback; it is
  // reported by the 'error' handler below.
  if (err) return;
  console.log(`[rfq-api] http://${HOST}:${PORT}`);
  try {
    await BackupService.runStartupBackup();
  } catch (e) {
    console.error('[backup] startup snapshot failed:', e);
  }
  BackupService.scheduleDailyBackup();
});

server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? `[rfq-api] port ${PORT} is already in use — is another instance running?`
      : '[rfq-api] server error:',
    err.code === 'EADDRINUSE' ? '' : err
  );
  if (!server.listening) process.exit(1); // cannot serve at all: exit cleanly with a clear message
});
