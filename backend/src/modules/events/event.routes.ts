import { Router, type RequestHandler } from 'express';
import { requireAdmin } from '../../middleware/auth.js';
import { parseId } from '../../params.js';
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

  router.put('/:id', requireAdmin, async (req, res) => {
    res.json({ event: await events.update(parseId(req.params.id), req.body) });
  });

  router.post('/:id/add-seats', requireAdmin, async (req, res) => {
    res.json({ event: await events.addSeats(parseId(req.params.id), req.body) });
  });

  router.delete('/:id', requireAdmin, async (req, res) => {
    await events.delete(parseId(req.params.id));
    res.status(204).end();
  });

  return router;
}
