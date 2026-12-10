/**
 * Creates the first admin (from ADMIN_EMAIL / ADMIN_PASSWORD) and some demo
 * events. Safe to run more than once: existing rows are left alone.
 *
 *   npm run seed
 */
import bcrypt from 'bcryptjs';
import { pool } from './pool.js';
import { runMigrations } from './migrations.js';

const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@12345';

const day = 86_400_000;
const at = (days: number, hour: number) => {
  const d = new Date(Date.now() + days * day);
  d.setUTCHours(hour - 5, 30, 0, 0); // hour in IST (UTC+5:30)
  return d;
};

const demoEvents = [
  ['SUNBURN-GOA', 'Sunburn Festival', 'Vagator Beach, Goa', 'concert', at(21, 16), 3499, 500],
  [
    'JSCONF-BLR',
    'JSConf India',
    'Bangalore International Exhibition Centre',
    'conference',
    at(14, 9),
    6500,
    300,
  ],
  ['IPL-FINAL', 'Cricket League Final', 'Narendra Modi Stadium, Ahmedabad', 'sports', at(35, 19), 2200, 1200],
  ['HAMLET-MUM', 'Hamlet (English)', 'Prithvi Theatre, Mumbai', 'theatre', at(6, 19), 800, 4],
  ['STANDUP-DEL', 'Stand-up Night', 'The Laugh Store, Delhi', 'comedy', at(3, 21), 599, 0],
  ['DEVFEST-AMD', 'DevFest Ahmedabad', 'Ahmedabad University', 'conference', at(28, 10), 0, 250],
  ['CLASSICAL-PUNE', 'Sawai Classical Evening', 'Ramanbaug, Pune', 'concert', at(45, 18), 1200, 150],
] as const;

await runMigrations(pool);

const hash = await bcrypt.hash(adminPassword, 10);
const admin = await pool.query(
  `INSERT INTO users (name, email, password_hash, role) VALUES ('Box Office', $1, $2, 'admin')
   ON CONFLICT (email) DO NOTHING RETURNING id`,
  [adminEmail, hash],
);
console.log(admin.rowCount ? `Created admin ${adminEmail}` : `Admin ${adminEmail} already exists`);

for (const [code, name, venue, category, startsAt, price, seats] of demoEvents) {
  await pool.query(
    `INSERT INTO events (code, name, venue, category, starts_at, ticket_price, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING`,
    [code, name, venue, category, startsAt, price, seats],
  );
}
console.log(`Seeded ${demoEvents.length} demo events (existing codes skipped).`);
await pool.end();
