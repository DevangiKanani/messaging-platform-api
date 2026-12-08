import { Router } from 'express';
import { HealthController } from '../controllers/health.controller';
import { MessageController } from '../controllers/message.controller';
import { WebhookController } from '../controllers/webhook.controller';
import { MessageRepository } from '../repositories/message.repository';
import { WebhookEventRepository } from '../repositories/webhookEvent.repository';
import { HealthService } from '../services/health.service';
import { MessageService } from '../services/message.service';
import { WebhookService } from '../services/webhook.service';
import { createHealthRouter } from './health.routes';
import { createMessageRouter } from './message.routes';
import { createWebhookRouter } from './webhook.routes';

export function createApiRouter(): Router {
  const rootRouter = Router();

  const messageRepository = new MessageRepository();
  const webhookEventRepository = new WebhookEventRepository();

  const messageService = new MessageService(messageRepository);
  const webhookService = new WebhookService(messageRepository, webhookEventRepository);
  const healthService = new HealthService();

  const messageController = new MessageController(messageService);
  const webhookController = new WebhookController(webhookService);
  const healthController = new HealthController(healthService);

  rootRouter.use('/', createHealthRouter(healthController));

  const v1Router = Router();
  v1Router.use('/', createMessageRouter(messageController));
  v1Router.use('/', createWebhookRouter(webhookController));

  rootRouter.use('/api/v1', v1Router);

  return rootRouter;
}
