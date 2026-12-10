import express from 'express';
import cors from 'cors';
import type { Db } from './db/pool.js';
import { config } from './config.js';
import { systemClock, type Clock } from './clock.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { UserRepository } from './modules/users/user.repository.js';
import { TokenService } from './modules/auth/token.service.js';
import { AuthService } from './modules/auth/auth.service.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { requireAuth } from './middleware/auth.js';
import { EventRepository } from './modules/events/event.repository.js';
import { EventService } from './modules/events/event.service.js';
import { eventRoutes } from './modules/events/event.routes.js';
import { BookingRepository } from './modules/bookings/booking.repository.js';
import { BookingService } from './modules/bookings/booking.service.js';
import { bookingRoutes } from './modules/bookings/booking.routes.js';

export interface AppDependencies {
  db: Db;
  clock?: Clock;
}

/**
 * Builds the Express application. Dependencies are passed in (not imported)
 * so tests and the real server can wire the same app to different resources.
 * This function is the composition root: the only place that knows how
 * repositories, services and routes are connected.
 */
export function createApp({ db, clock = systemClock }: AppDependencies) {
  const users = new UserRepository(db);
  const tokens = new TokenService(config.jwtSecret, config.jwtExpiresIn);
  const auth = new AuthService(users, tokens);
  const events = new EventService(new EventRepository(db), clock);
  const bookings = new BookingService(db, new BookingRepository(), clock);
  const authenticate = requireAuth(tokens);

  const app = express();
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', authRoutes(auth));
  app.use('/api', bookingRoutes(bookings, authenticate));
  app.use('/api/events', eventRoutes(events, authenticate));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
