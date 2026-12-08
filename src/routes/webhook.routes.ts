import { Router } from 'express';
import { WebhookController } from '../controllers/webhook.controller';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { providerWebhookSchema } from '../validators/webhook.validator';

export function createWebhookRouter(webhookController: WebhookController): Router {
  const router = Router();

  router.post(
    '/webhooks/provider',
    validate({ body: providerWebhookSchema }),
    asyncHandler(webhookController.handleProviderWebhook)
  );

  return router;
}
