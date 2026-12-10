import { describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';

describe('GET /api/health', () => {
  const { api } = setupTestApp();

  it('reports that the API is up', async () => {
    const res = await api().get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});
