import type { RequestHandler } from 'express';
import { forbidden, unauthorized } from '../errors.js';
import type { TokenService } from '../modules/auth/token.service.js';
import type { Role } from '../modules/users/user.repository.js';

export interface AuthContext {
  userId: number;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/** Requires a valid `Authorization: Bearer <jwt>` header and exposes it as req.auth. */
export function requireAuth(tokens: TokenService): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    const payload = scheme === 'Bearer' && token ? tokens.verify(token) : null;
    if (!payload) {
      next(unauthorized('A valid bearer token is required'));
      return;
    }
    req.auth = { userId: payload.sub, role: payload.role };
    next();
  };
}

/** Must run after requireAuth. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.auth?.role !== 'admin') {
    next(forbidden('Only admins can do this'));
    return;
  }
  next();
};

/** Reads the authenticated user set by requireAuth. */
export function currentUser(req: { auth?: AuthContext }): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
