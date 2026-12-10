import pg from 'pg';
import { config } from '../config.js';

// NUMERIC (type id 1700) comes back as a string by default; prices fit safely in a JS number.
pg.types.setTypeParser(1700, (value) => Number(value));

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 20 });

export type Db = pg.Pool;
