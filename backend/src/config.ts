import 'dotenv/config';

/**
 * Centralised, typed access to environment configuration.
 * Tests use TEST_DATABASE_URL so they never touch development data.
 */
const isTest = process.env.NODE_ENV === 'test';

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: isTest
    ? (process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/ticketing_test')
    : (process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/ticketing'),
  jwtSecret: process.env.JWT_SECRET ?? 'change-me-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
