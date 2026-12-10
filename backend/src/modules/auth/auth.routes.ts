import { Router } from 'express';
import type { AuthService } from './auth.service.js';

export function authRoutes(auth: AuthService) {
  const router = Router();

  router.post('/register', async (req, res) => {
    res.status(201).json(await auth.register(req.body));
  });

  return router;
}
