export class ApiError extends Error {}
export const tokenStore = { get: (): string | null => null, set: (_t: string | null) => {} };
export async function apiRequest<T>(_path: string, _options: object = {}): Promise<T> {
  throw new Error('not implemented');
}
