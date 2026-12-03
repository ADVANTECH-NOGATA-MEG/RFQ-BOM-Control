import { Router } from 'express';
import { SqliteStore } from '../db/SqliteStore.mjs';
import { LruCache } from '../cache/LruCache.mjs';
import { SseBroadcaster } from '../sse/SseBroadcaster.mjs';

const router = Router();
const cache = new LruCache(1);
const COLLECTION = 'users';

const DEFAULT_ADMIN = {
  id: 'usr-admin',
  name: 'Administrator',
  username: 'admin',
  email: '',
  password: btoa('admin'),
  role: 'admin',
  created_at: new Date().toISOString()
};

function getAll() {
  let rows = cache.get(COLLECTION);
  if (!rows) {
    rows = SqliteStore.readAll(COLLECTION);
    if (!rows.length) {
      SqliteStore.upsert(COLLECTION, DEFAULT_ADMIN, { id: DEFAULT_ADMIN.id });
      rows = [DEFAULT_ADMIN];
    }
    cache.set(COLLECTION, rows);
  }
  return rows;
}

router.get('/', (_req, res) => {
  res.json({ data: getAll(), error: null });
});

router.post('/', (req, res) => {
  const user = req.body;
  if (!user?.id || !user?.username) return res.status(400).json({ error: 'id and username required' });
  SqliteStore.upsert(COLLECTION, user, { id: user.id });
  cache.invalidate(COLLECTION);
  SseBroadcaster.broadcast({ collection: COLLECTION, action: 'upsert', data: user });
  res.json({ data: user, error: null });
});

router.delete('/:id', (req, res) => {
  const deleted = SqliteStore.remove(COLLECTION, 'id', req.params.id);
  cache.invalidate(COLLECTION);
  const remaining = getAll();
  if (!remaining.length) {
    SqliteStore.upsert(COLLECTION, DEFAULT_ADMIN, { id: DEFAULT_ADMIN.id });
    cache.invalidate(COLLECTION);
  }
  if (deleted) SseBroadcaster.broadcast({ collection: COLLECTION, action: 'delete', id: req.params.id });
  res.json({ data: null, meta: { deleted: deleted > 0 }, error: null });
});

export default router;
