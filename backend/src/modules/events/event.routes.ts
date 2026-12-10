import { Router, type RequestHandler } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import type { EventService } from './event.service.js';

/** All event routes are protected; `authenticate` is applied to the whole router. */
export function eventRoutes(events: EventService, authenticate: RequestHandler) {
  const router = Router();
  router.use(authenticate);

  router.get('/', async (_req, res) => {
    res.json({ events: await events.listUpcoming() });
  });

  router.get('/search', async (req, res) => {
    res.json({ events: await events.search(req.query) });
  });

  router.post('/', requireAdmin, async (req, res) => {
    res.status(201).json({ event: await events.create(req.body) });
  });

  return router;
}
