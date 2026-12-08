import { Router } from 'express';
import { MessageController } from '../controllers/message.controller';
import {
  optionalTenantHeader,
  requireTenantHeader
} from '../middlewares/tenantAuth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import {
  conversationMessagesParamSchema,
  conversationMessagesQuerySchema,
  createMessageSchema,
  messageIdParamSchema
} from '../validators/message.validator';

export function createMessageRouter(messageController: MessageController): Router {
  const router = Router();

  router.post(
    '/messages',
    optionalTenantHeader,
    validate({ body: createMessageSchema }),
    asyncHandler(messageController.createMessage)
  );

  router.get(
    '/messages/:messageId',
    requireTenantHeader,
    validate({ params: messageIdParamSchema }),
    asyncHandler(messageController.getMessageById)
  );

  router.get(
    '/conversations/:conversationId/messages',
    requireTenantHeader,
    validate({
      params: conversationMessagesParamSchema,
      query: conversationMessagesQuerySchema
    }),
    asyncHandler(messageController.listConversationMessages)
  );

  return router;
}
