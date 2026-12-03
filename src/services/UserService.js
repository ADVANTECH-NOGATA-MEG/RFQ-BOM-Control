import { api } from './api.js';

const safeBToA = (str) => {
  try { return btoa(unescape(encodeURIComponent(str))); } catch { return btoa(str); }
};

export const UserService = {
  getUsers: async () => {
    const res = await api.get('/api/users');
    return (res?.data || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  authenticate: async (username, password) => {
    const users = await UserService.getUsers();
    const clean = String(username || '').trim().toLowerCase();
    const encoded = safeBToA(String(password || '').trim());
    return users.find((u) => String(u.username || '').trim().toLowerCase() === clean && u.password === encoded) || null;
  },

  addUser: async (user) => {
    const users = await UserService.getUsers();
    const clean = String(user.username || '').trim();
    if (users.some((u) => String(u.username || '').toLowerCase() === clean.toLowerCase())) {
      return { success: false, message: 'Username already exists' };
    }
    const newUser = {
      id: `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: user.name || '',
      username: clean,
      email: String(user.email || '').trim(),
      password: safeBToA(String(user.password || '').trim()),
      role: user.role || 'user',
      created_at: new Date().toISOString()
    };
    await api.post('/api/users', newUser);
    return { success: true, user: newUser };
  },

  updateUser: async (id, updates) => {
    const users = await UserService.getUsers();
    const existing = users.find((u) => u.id === id);
    if (!existing) return { success: false, message: 'User not found' };
    const cleanUsername = updates.username ? String(updates.username).trim() : existing.username;
    if (users.some((u) => u.id !== id && String(u.username || '').toLowerCase() === cleanUsername.toLowerCase())) {
      return { success: false, message: 'Username already exists' };
    }
    const updated = {
      ...existing,
      ...updates,
      username: cleanUsername,
      email: updates.email !== undefined ? String(updates.email || '').trim() : existing.email,
      password: updates.password ? safeBToA(String(updates.password).trim()) : existing.password
    };
    await api.post('/api/users', updated);
    return { success: true, user: updated };
  },

  deleteUser: async (id) => {
    await api.del(`/api/users/${encodeURIComponent(id)}`);
    return { success: true };
  }
};
