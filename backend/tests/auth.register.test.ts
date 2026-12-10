import { describe, expect, it } from 'vitest';
import { setupTestApp } from './helpers.js';

describe('POST /api/auth/register', () => {
  const { api, db } = setupTestApp();
  const valid = { name: 'Asha Patel', email: 'asha@example.com', password: 'secret123' };

  it('creates a regular user and returns it without the password', async () => {
    const res = await api().post('/api/auth/register').send(valid);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Asha Patel', email: 'asha@example.com', role: 'user' });
    expect(res.body.user.id).toEqual(expect.any(Number));
    expect(res.body.user).not.toHaveProperty('password');
    expect(res.body.user).not.toHaveProperty('passwordHash');
  });

  it('returns a token so the user is signed in straight away', async () => {
    const res = await api().post('/api/auth/register').send(valid);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('stores a hash, never the plain-text password', async () => {
    await api().post('/api/auth/register').send(valid);
    const { rows } = await db.query('SELECT password_hash FROM users WHERE email = $1', [valid.email]);
    expect(rows[0].password_hash).not.toBe(valid.password);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  it('treats email addresses case-insensitively and rejects duplicates', async () => {
    await api().post('/api/auth/register').send(valid);
    const res = await api()
      .post('/api/auth/register')
      .send({ ...valid, email: 'ASHA@Example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('ignores any role sent by the client, so nobody can self-register as admin', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  it.each([
    ['missing name', { email: 'a@b.com', password: 'secret123' }],
    ['invalid email', { name: 'A', email: 'not-an-email', password: 'secret123' }],
    ['short password', { name: 'A', email: 'a@b.com', password: '123' }],
  ])('rejects %s with a validation error', async (_label, body) => {
    const res = await api().post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toEqual(expect.any(String));
  });
});
