import { Router, type RequestHandler } from 'express';
import { currentUser } from '../../middleware/auth.js';
import { parseId } from '../../params.js';
import type { BookingService } from './booking.service.js';

/** Mounted at /api. Every route here requires a signed-in user. */
export function bookingRoutes(bookings: BookingService, authenticate: RequestHandler) {
  const router = Router();

  router.post('/events/:id/book', authenticate, async (req, res) => {
    const booking = await bookings.book(currentUser(req).userId, parseId(req.params.id), req.body);
    res.status(201).json({ booking });
  });

  router.get('/bookings/me', authenticate, async (req, res) => {
    res.json({ bookings: await bookings.listMine(currentUser(req).userId) });
  });

  router.post('/bookings/:id/cancel', authenticate, async (req, res) => {
    const booking = await bookings.cancel(currentUser(req).userId, parseId(req.params.id));
    res.json({ booking });
  });

  return router;
}
