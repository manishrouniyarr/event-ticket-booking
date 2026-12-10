import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from '../users/user.repository.js';

export interface TokenPayload {
  sub: number;
  role: Role;
}

/** Issues and verifies the JWTs that protect the API. */
export class TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  sign(payload: TokenPayload): string {
    return jwt.sign({ role: payload.role }, this.secret, {
      subject: String(payload.sub),
      expiresIn: this.expiresIn as SignOptions['expiresIn'],
    });
  }

  /** Returns null for any invalid, tampered or expired token. */
  verify(token: string): TokenPayload | null {
    try {
      const decoded = jwt.verify(token, this.secret) as jwt.JwtPayload;
      const role = decoded.role as Role;
      if (!decoded.sub || (role !== 'user' && role !== 'admin')) return null;
      return { sub: Number(decoded.sub), role };
    } catch {
      return null;
    }
  }
}
