import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { DatabaseOpsService } from '../services/DatabaseOpsService';
import { AuditService } from '../services/AuditService';
import { useLanguage } from '../context/LanguageContext';
import { t } from '../i18n/translator';
import { getAuditActionLabel } from '../utils/auditActionLabel';

export default function DatabaseControl() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [health, setHealth] = useState(null);
  const [tableStats, setTableStats] = useState([]);
  const [lastSnapshot, setLastSnapshot] = useState(null);
  const [recentAudits, setRecentAudits] = useState([]);
  const [backupEnabled, setBackupEnabled] = useState(true);
  const [isTogglingBackup, setIsTogglingBackup] = useState(false);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [snapshotMessage, setSnapshotMessage] = useState('');
  const [backupList, setBackupList] = useState([]);
  const [selectedBackup, setSelectedBackup] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState('');

  useEffect(() => {
    const load = async () => {
      const [healthResult, tableStatsResult, auditLogs, backupStatus, backupListResult] = await Promise.all([
        DatabaseOpsService.getHealth(),
        DatabaseOpsService.getTableStats(),
        AuditService.getLogs({}),
        DatabaseOpsService.getBackupStatus().catch(() => null),
        DatabaseOpsService.listBackups().catch(() => []),
      ]);

      setHealth(healthResult);
      setTableStats(tableStatsResult);
      setRecentAudits(auditLogs.slice(0, 5));

      if (backupStatus) {
        setBackupEnabled(backupStatus.enabled ?? true);
        if (backupStatus.lastBackup) {
          setLastSnapshot({
            ...backupStatus.lastBackup,
            createdAt: backupStatus.lastBackup.at || backupStatus.lastBackup.createdAt,
          });
        }
      }
      setBackupList(backupListResult);
    };

    load();
  }, []);

  const tableSummary = useMemo(() => {
    const totalRows = tableStats.reduce((sum, table) => sum + Number(table.count || 0), 0);
    const unhealthy = tableStats.filter((table) => table.status === 'error').length;

    return { totalRows, unhealthy };
  }, [tableStats]);

  const handleToggleBackup = async () => {
    setIsTogglingBackup(true);
    try {
      const status = await DatabaseOpsService.setBackupEnabled(!backupEnabled);
      if (status) setBackupEnabled(status.enabled ?? !backupEnabled);
    } catch (error) {
      setSnapshotMessage(t('db.backupToggleFailed', { message: error?.message || t('auth.unknownError', {}, language) }, language));
    } finally {
      setIsTogglingBackup(false);
    }
  };

  const handleCreateSnapshot = async () => {
    setIsCreatingSnapshot(true);
    setSnapshotMessage('');

    try {
      const snapshot = await DatabaseOpsService.createBackupSnapshot(user?.name || 'System');
      setLastSnapshot(snapshot);
      setSnapshotMessage(t('db.snapshotCreated', { id: snapshot.id }, language));
    } catch (error) {
      setSnapshotMessage(t('db.snapshotFailed', { message: error?.message || t('auth.unknownError', {}, language) }, language));
    } finally {
      setIsCreatingSnapshot(false);
    }
  };

  const handleRestore = async () => {
    if (!selectedBackup) return;
    setIsRestoring(true);
    setRestoreMessage('');
    try {
      const result = await DatabaseOpsService.restoreFromBackup(selectedBackup);
      const ts = result?.preRestoreAt
        ? new Date(result.preRestoreAt).toLocaleString()
        : '--';
      setRestoreMessage(t('db.restoreSuccess', { preRestoreAt: ts }, language));
      // refresh backup list so pre-restore snapshot appears
      const updated = await DatabaseOpsService.listBackups().catch(() => []);
      setBackupList(updated);
    } catch (error) {
      setRestoreMessage(
        t('db.restoreFailed', { message: error?.message || t('auth.unknownError', {}, language) }, language)
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <h2 style={{ margin: 0 }}>{t('db.title', {}, language)}</h2>

      <section style={cardStyle}>
        <h3 style={headingStyle}>{t('db.health', {}, language)}</h3>
        <p style={{ margin: '0.25rem 0' }}>{t('db.status', {}, language)}: {health?.healthy ? t('db.healthy', {}, language) : t('db.unhealthy', {}, language)}</p>
        <p style={{ margin: '0.25rem 0' }}>{t('db.latency', {}, language)}: {health?.latencyMs ?? '--'} ms</p>
        <p style={{ margin: '0.25rem 0' }}>{t('db.lastError', {}, language)}: {health?.lastError || t('db.none', {}, language)}</p>
      </section>

      <section style={cardStyle}>
        <h3 style={headingStyle}>{t('db.tableStats', {}, language)}</h3>
        <p style={{ margin: '0.25rem 0' }}>{t('db.totalRows', {}, language)}: {tableSummary.totalRows}</p>
        <p style={{ margin: '0.25rem 0' }}>{t('db.tablesWithErrors', {}, language)}: {tableSummary.unhealthy}</p>
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.1rem' }}>
          {tableStats.map((table) => (
            <li key={table.table}>
              {table.table}: {table.count} ({table.status || t('db.ok', {}, language)})
            </li>
          ))}
        </ul>
      </section>

      <section style={cardStyle}>
        <h3 style={headingStyle}>{t('db.backupSnapshotStatus', {}, language)}</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '0.5rem 0' }}>
          <span>
            {t('db.systemBackup', {}, language)}:{' '}
            <strong style={{ color: backupEnabled ? 'var(--success, #16a34a)' : 'var(--danger, #dc2626)' }}>
              {backupEnabled ? t('db.backupEnabled', {}, language) : t('db.backupDisabled', {}, language)}
            </strong>
          </span>
          <button
            type="button"
            onClick={handleToggleBackup}
            disabled={isTogglingBackup}
            style={{ ...buttonStyle, background: backupEnabled ? 'var(--danger, #dc2626)' : 'var(--success, #16a34a)', marginTop: 0 }}
          >
            {backupEnabled ? t('db.disableBackup', {}, language) : t('db.enableBackup', {}, language)}
          </button>
        </div>
        {lastSnapshot ? (
          <>
            <p style={{ margin: '0.25rem 0' }}>{t('db.lastSnapshotId', {}, language)}: {lastSnapshot.id}</p>
            <p style={{ margin: '0.25rem 0' }}>
              {t('db.createdAt', {}, language)}: {
                lastSnapshot.createdAt
                  ? new Date(lastSnapshot.createdAt).toLocaleString()
                  : t('db.none', {}, language)
              }
            </p>
          </>
        ) : (
          <p style={{ margin: '0.25rem 0' }}>{t('db.noSnapshotFound', {}, language)}</p>
        )}
        <button type="button" onClick={handleCreateSnapshot} disabled={isCreatingSnapshot} style={buttonStyle}>
          {isCreatingSnapshot ? t('db.creating', {}, language) : t('db.createBackupSnapshot', {}, language)}
        </button>
        {snapshotMessage && <p style={{ margin: '0.5rem 0 0' }}>{snapshotMessage}</p>}
      </section>

      <section style={cardStyle}>
        <h3 style={headingStyle}>{t('db.restoreTitle', {}, language)}</h3>
        {backupList.length === 0 ? (
          <p style={{ margin: '0.5rem 0' }}>{t('db.noBackupsFound', {}, language)}</p>
        ) : (
          <>
            <label
              htmlFor="backup-restore-select"
              style={{ display: 'block', marginTop: '0.5rem', marginBottom: '0.25rem', fontSize: '0.875rem' }}
            >
              {t('db.selectBackup', {}, language)}
            </label>
            <select
              id="backup-restore-select"
              value={selectedBackup}
              onChange={(e) => { setSelectedBackup(e.target.value); setRestoreMessage(''); }}
              style={{
                display: 'block',
                marginTop: '0.5rem',
                padding: '0.45rem 0.6rem',
                borderRadius: '8px',
                border: '1px solid var(--glass-border)',
                width: '100%',
                maxWidth: '400px',
                fontSize: '0.9rem',
              }}
            >
              <option value="">{t('db.selectBackup', {}, language)}</option>
              {backupList.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.date} ({b.label}) — {b.files.length} files
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleRestore}
              disabled={!selectedBackup || isRestoring}
              style={{ ...buttonStyle, marginTop: '0.5rem' }}
            >
              {isRestoring ? t('db.restoring', {}, language) : t('db.restoreButton', {}, language)}
            </button>
          </>
        )}
        {restoreMessage && (
          <p style={{ margin: '0.5rem 0 0' }}>{restoreMessage}</p>
        )}
      </section>

      <section style={cardStyle}>
        <h3 style={headingStyle}>{t('db.recentAuditSummary', {}, language)}</h3>
        {recentAudits.length === 0 ? (
          <p style={{ margin: '0.25rem 0' }}>{t('db.noAuditRecords', {}, language)}</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
            {recentAudits.map((record) => (
              <li key={record.id}>
                {t('db.auditRecordLine', { action: getAuditActionLabel(record.action, language), target: record.target, user: record.user }, language)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

const cardStyle = {
  background: 'white',
  border: '1px solid var(--glass-border)',
  borderRadius: '12px',
  padding: '1rem',
};

const headingStyle = {
  margin: 0,
  fontSize: '1rem',
};

const buttonStyle = {
  marginTop: '0.5rem',
  padding: '0.55rem 0.8rem',
  borderRadius: '8px',
  border: '1px solid var(--glass-border)',
  background: 'var(--accent)',
  color: 'white',
  cursor: 'pointer',
};
