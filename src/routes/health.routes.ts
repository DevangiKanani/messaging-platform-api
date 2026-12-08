import { Router } from 'express';
import { HealthController } from '../controllers/health.controller';
import { asyncHandler } from '../utils/asyncHandler';

export function createHealthRouter(healthController: HealthController): Router {
  const router = Router();

  router.get('/health', asyncHandler(healthController.getHealth));

  return router;
}
