import { afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';

/**
 * Gives a test file a fresh app and an empty database before every test.
 */
export function setupTestApp() {
  const app = createApp({ db: pool });

  beforeEach(async () => {
    const { rows } = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> 'schema_migrations'`,
    );
    if (rows.length) {
      const tables = rows.map((r) => `"${r.tablename}"`).join(', ');
      await pool.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    }
  });

  afterAll(async () => {
    await pool.end();
  });

  return { app, api: () => request(app), db: pool };
}
