import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { setupTestApp } from './helpers.js';

describe('POST /api/auth/login', () => {
  const { api } = setupTestApp();
  const account = { name: 'Ravi Kumar', email: 'ravi@example.com', password: 'secret123' };

  const register = () => api().post('/api/auth/register').send(account);

  it('returns the user and a signed JWT for valid credentials', async () => {
    await register();
    const res = await api()
      .post('/api/auth/login')
      .send({ email: account.email, password: account.password });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: account.email, role: 'user' });
    const payload = jwt.verify(res.body.token, 'test-secret') as jwt.JwtPayload;
    expect(payload.sub).toBe(String(res.body.user.id));
    expect(payload.role).toBe('user');
  });

  it('accepts the email in any letter case', async () => {
    await register();
    const res = await api()
      .post('/api/auth/login')
      .send({ email: 'RAVI@example.com', password: account.password });
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    await register();
    const res = await api()
      .post('/api/auth/login')
      .send({ email: account.email, password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('gives the same answer for an unknown email, so accounts cannot be discovered', async () => {
    const res = await api()
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'whatever1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('rejects a request without a password with 400', async () => {
    const res = await api().post('/api/auth/login').send({ email: account.email });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
