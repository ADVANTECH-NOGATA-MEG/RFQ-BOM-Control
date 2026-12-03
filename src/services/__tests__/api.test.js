import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';

describe('api service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns parsed json for successful GET', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ id: 1 }] }),
    });

    const out = await api.get('/api/test');
    expect(out.data).toHaveLength(1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('returns null for 204 responses', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      json: async () => ({}),
    });

    const out = await api.del('/api/test/1');
    expect(out).toBeNull();
  });

  it('throws API error message from body', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: 'bad input' }),
    });

    await expect(api.post('/api/test', { x: 1 })).rejects.toThrow('bad input');
  });

  it('retries GET on transient failure and succeeds', async () => {
    global.fetch = vi.fn()
      .mockRejectedValueOnce(new Error('temporary'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: 'ok' }),
      });

    const out = await api.get('/api/retry');
    expect(out.data).toBe('ok');
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry POST by default', async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(api.post('/api/post', { a: 1 })).rejects.toThrow('boom');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('supports overriding retries for GET', async () => {
    global.fetch = vi.fn()
      .mockRejectedValueOnce(new Error('one'))
      .mockRejectedValueOnce(new Error('two'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: 'ok' }),
      });

    const out = await api.get('/api/retry3', { retries: 3 });
    expect(out.data).toBe('ok');
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });
});
