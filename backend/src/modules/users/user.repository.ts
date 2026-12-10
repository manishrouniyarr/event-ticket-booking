import type { Db } from '../../db/pool.js';

export type Role = 'user' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface UserWithPassword extends User {
  passwordHash: string;
}

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
  role?: Role;
}

const columns = 'id, name, email, role, password_hash AS "passwordHash"';

/** All SQL for the users table lives here. */
export class UserRepository {
  constructor(private readonly db: Db) {}

  async findByEmail(email: string): Promise<UserWithPassword | null> {
    const { rows } = await this.db.query<UserWithPassword>(
      `SELECT ${columns} FROM users WHERE email = $1`,
      [email],
    );
    return rows[0] ?? null;
  }

  /** Returns null when the email is already taken (unique constraint). */
  async create(user: NewUser): Promise<User | null> {
    const { rows } = await this.db.query<User>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO NOTHING
       RETURNING id, name, email, role`,
      [user.name, user.email, user.passwordHash, user.role ?? 'user'],
    );
    return rows[0] ?? null;
  }
}
