import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, onUnauthorized, tokenStore } from './client';

const respond = (status: number, body?: unknown) =>
  vi.fn().mockResolvedValue(new Response(body === undefined ? null : JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe('apiRequest', () => {
  it('sends JSON with the stored bearer token and returns the parsed body', async () => {
    const fetchMock = respond(200, { ok: true });
    vi.stubGlobal('fetch', fetchMock);
    tokenStore.set('abc');

    const result = await apiRequest('/api/things', { method: 'POST', body: { a: 1 } });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/things');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"a":1}');
    expect(init.headers.Authorization).toBe('Bearer abc');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('omits the Authorization header when signed out', async () => {
    const fetchMock = respond(200, {});
    vi.stubGlobal('fetch', fetchMock);
    await apiRequest('/api/x');
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it("throws an ApiError carrying the server's code and message", async () => {
    vi.stubGlobal(
      'fetch',
      respond(409, { error: { code: 'NOT_ENOUGH_SEATS', message: 'Only 2 seats are available' } }),
    );
    const error = await apiRequest('/api/x').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: 'NOT_ENOUGH_SEATS',
      message: 'Only 2 seats are available',
    });
  });

  it('returns undefined for 204 No Content', async () => {
    vi.stubGlobal('fetch', respond(204));
    expect(await apiRequest('/api/x', { method: 'DELETE' })).toBeUndefined();
  });

  it('turns a network failure into a readable ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await apiRequest('/api/x').catch((e) => e);
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('builds query strings, skipping empty values', async () => {
    const fetchMock = respond(200, {});
    vi.stubGlobal('fetch', fetchMock);
    await apiRequest('/api/events/search', { query: { name: 'jazz', venue: '', category: undefined } });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/events/search?name=jazz');
  });
});

describe('session expiry', () => {
  it('calls the unauthorized handler when a signed-in request gets 401', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    tokenStore.set('expired');
    vi.stubGlobal(
      'fetch',
      respond(401, { error: { code: 'UNAUTHORIZED', message: 'A valid bearer token is required' } }),
    );

    await apiRequest('/api/events').catch(() => {});

    expect(handler).toHaveBeenCalledOnce();
  });

  it('does not call it for a failed login (no token yet)', async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    vi.stubGlobal(
      'fetch',
      respond(401, { error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' } }),
    );

    await apiRequest('/api/auth/login', { method: 'POST', body: {} }).catch(() => {});

    expect(handler).not.toHaveBeenCalled();
  });
});
