import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { AppError, conflict } from '../../errors.js';
import { validate } from '../../validation.js';
import type { User, UserRepository } from '../users/user.repository.js';
import type { TokenService } from './token.service.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.email('Invalid email address').trim().toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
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
    return this.signIn(user);
  }

  async login(input: unknown): Promise<AuthResult> {
    const { email, password } = validate(loginSchema, input);
    const found = await this.users.findByEmail(email);
    // Same error whether the email or the password is wrong: no account enumeration.
    if (!found || !(await bcrypt.compare(password, found.passwordHash))) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }
    const { passwordHash: _omit, ...user } = found;
    return this.signIn(user);
  }

  private signIn(user: User): AuthResult {
    return { user, token: this.tokens.sign({ sub: user.id, role: user.role }) };
  }
}
