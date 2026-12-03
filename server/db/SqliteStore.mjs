import Database from 'better-sqlite3';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DATA_DIR } from '../config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');
const DB_PATH = path.join(DATA_DIR, 'rfq.db');

export function createStore(dbPath) {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));

  return {
    readAll(table) {
      return db.prepare(`SELECT data FROM "${table}"`).all().map((r) => JSON.parse(r.data));
    },

    upsert(table, record, extraCols = {}) {
      const allCols = { ...extraCols, data: JSON.stringify(record) };
      const cols = Object.keys(allCols).map((c) => `"${c}"`).join(', ');
      const placeholders = Object.keys(allCols).map((c) => `@${c}`).join(', ');
      db.prepare(`INSERT OR REPLACE INTO "${table}" (${cols}) VALUES (${placeholders})`).run(allCols);
    },

    remove(table, idCol, idValue) {
      return db.prepare(`DELETE FROM "${table}" WHERE "${idCol}" = ?`).run(idValue).changes;
    },

    writeAll(table, rows, toExtraCols = () => ({})) {
      const tx = db.transaction(() => {
        db.prepare(`DELETE FROM "${table}"`).run();
        for (const row of rows) {
          const extraCols = toExtraCols(row);
          const allCols = { ...extraCols, data: JSON.stringify(row) };
          const cols = Object.keys(allCols).map((c) => `"${c}"`).join(', ');
          const placeholders = Object.keys(allCols).map((c) => `@${c}`).join(', ');
          db.prepare(`INSERT INTO "${table}" (${cols}) VALUES (${placeholders})`).run(allCols);
        }
      });
      tx();
    },
  };
}

let _store;
function getStore() {
  if (!_store) _store = createStore(DB_PATH);
  return _store;
}

export const SqliteStore = {
  readAll: (table) => getStore().readAll(table),
  upsert: (table, record, extraCols) => getStore().upsert(table, record, extraCols),
  remove: (table, idCol, idValue) => getStore().remove(table, idCol, idValue),
  writeAll: (table, rows, toExtraCols) => getStore().writeAll(table, rows, toExtraCols),
};
