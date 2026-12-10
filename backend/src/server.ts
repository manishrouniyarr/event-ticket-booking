import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { runMigrations } from './db/migrations.js';

await runMigrations(pool);
createApp({ db: pool }).listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});
