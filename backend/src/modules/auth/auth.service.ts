import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { conflict } from '../../errors.js';
import { validate } from '../../validation.js';
import type { User, UserRepository } from '../users/user.repository.js';
import type { TokenService } from './token.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.email('Invalid email address').trim().toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
});

export interface AuthResult {
  user: User;
  token: string;
}

const BCRYPT_ROUNDS = 10;

export class AuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly tokens: TokenService,
  ) {}

  async register(input: unknown): Promise<AuthResult> {
    // Only the whitelisted fields are read, so a client-supplied "role" is ignored.
    const { name, email, password } = validate(registerSchema, input);
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await this.users.create({ name, email, passwordHash });
    if (!user) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
    return { user, token: this.tokens.sign({ sub: user.id, role: user.role }) };
  }
}
