import express from 'express';
import cors from 'cors';
import type { Db } from './db/pool.js';
import { config } from './config.js';

export interface AppDependencies {
  db: Db;
}

/**
 * Builds the Express application. Dependencies are passed in (not imported)
 * so tests and the real server can wire the same app to different resources.
 */
export function createApp(_deps: AppDependencies) {
  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
