import Joi from 'joi';
import { WEBHOOK_STATUSES } from '../utils/statusTransitions';

export const providerWebhookSchema = Joi.object({
  eventId: Joi.string().trim().min(1).max(128).required(),
  messageId: Joi.string().trim().min(1).max(128).required(),
  status: Joi.string()
    .valid(...WEBHOOK_STATUSES)
    .required(),
  occurredAt: Joi.string().isoDate().required()
});
