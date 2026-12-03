import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const SCHEMA_PATH = path.join(ROOT, 'server', 'db', 'schema.sql');
const DB_PATH = path.join(DATA_DIR, 'rfq.db');

async function readJson(file) {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.exec(readFileSync(SCHEMA_PATH, 'utf8'));

async function migrateRfqs() {
  const rows = await readJson(path.join(DATA_DIR, 'rfqs.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO rfqs (id, version, status, created_at, data) VALUES (@id, @version, @status, @created_at, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, version: r.version, status: r.status ?? null, created_at: r.created_at ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`rfqs: migrated ${rows.length} records`);
}

async function migrateBoms() {
  const rows = await readJson(path.join(DATA_DIR, 'boms.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO boms (id, rfq_id, data) VALUES (@id, @rfq_id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, rfq_id: r.rfq_id ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`boms: migrated ${rows.length} records`);
}

async function migrateMaterials() {
  const rows = await readJson(path.join(DATA_DIR, 'materials.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO materials (partNo, code, data) VALUES (@partNo, @code, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ partNo: r.partNo, code: r.partNo ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`materials: migrated ${rows.length} records`);
}

async function migrateAudit() {
  const rows = await readJson(path.join(DATA_DIR, 'audit.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO audit (id, created_at, data) VALUES (@id, @created_at, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, created_at: r.timestamp ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`audit: migrated ${rows.length} records`);
}

async function migrateUsers() {
  const rows = await readJson(path.join(DATA_DIR, 'users.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO users (id, data) VALUES (@id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`users: migrated ${rows.length} records`);
}

async function migrateRoles() {
  const rows = await readJson(path.join(DATA_DIR, 'roles.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO roles (id, data) VALUES (@id, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`roles: migrated ${rows.length} records`);
}

async function migrateIntegrationJobs() {
  const rows = await readJson(path.join(DATA_DIR, 'integration-jobs.json'));
  const stmt = db.prepare('INSERT OR REPLACE INTO integration_jobs (id, status, data) VALUES (@id, @status, @data)');
  const tx = db.transaction(() => {
    for (const r of rows) {
      stmt.run({ id: r.id, status: r.status ?? null, data: JSON.stringify(r) });
    }
  });
  tx();
  console.log(`integration_jobs: migrated ${rows.length} records`);
}

await migrateRfqs();
await migrateBoms();
await migrateMaterials();
await migrateAudit();
await migrateUsers();
await migrateRoles();
await migrateIntegrationJobs();

console.log('\nMigration complete. DB saved to:', DB_PATH);
db.close();
