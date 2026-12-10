import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import type { Db } from '../src/db/pool.js';
import { runMigrations } from '../src/db/migrations.js';
import { setupTestApp } from './helpers.js';
import { bearer } from './fixtures.js';

describe('cross-cutting HTTP behaviour', () => {
  const { api, db } = setupTestApp();

  it('answers malformed JSON with a 400 instead of crashing', async () => {
    const res = await api()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('answers unknown routes with a JSON 404', async () => {
    const res = await api().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign({ role: 'user' }, 'test-secret', { subject: '1', expiresIn: -10 });
    const res = await api().get('/api/events').set(bearer(expired));
    expect(res.status).toBe(401);
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = jwt.sign({ role: 'admin' }, 'attacker-secret', { subject: '1' });
    const res = await api().get('/api/events').set(bearer(forged));
    expect(res.status).toBe(401);
  });

  it('rejects a well-signed token that carries an unknown role', async () => {
    const odd = jwt.sign({ role: 'superuser' }, 'test-secret', { subject: '1' });
    const res = await api().get('/api/events').set(bearer(odd));
    expect(res.status).toBe(401);
  });

  it('hides internal errors behind a generic 500', async () => {
    const brokenDb = {
      query: () => Promise.reject(new Error('connection refused: secret-host:5432')),
    } as unknown as Db;
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(createApp({ db: brokenDb }))
      .post('/api/auth/login')
      .send({ email: 'a@b.com', password: 'secret123' });

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong' });
    expect(JSON.stringify(res.body)).not.toContain('secret-host');
    spy.mockRestore();
  });

  it('migrations are idempotent: a second run applies nothing', async () => {
    expect(await runMigrations(db)).toEqual([]);
  });
});
