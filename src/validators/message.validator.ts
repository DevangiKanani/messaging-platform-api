import Joi from 'joi';
import { env } from '../config/env';

const E164_PHONE_REGEX = /^\+[1-9]\d{6,14}$/;

export const createMessageSchema = Joi.object({
  tenantId: Joi.string().trim().min(1).max(100).required(),
  conversationId: Joi.string().trim().min(1).max(100).required(),
  to: Joi.string()
    .trim()
    .pattern(E164_PHONE_REGEX)
    .required()
    .messages({
      'string.pattern.base': '"to" must be a valid E.164 phone number (e.g. +919876543210)'
    }),
  text: Joi.string().trim().min(1).max(4096).required()
});

export const messageIdParamSchema = Joi.object({
  messageId: Joi.string().trim().min(1).max(128).required()
});

export const conversationMessagesParamSchema = Joi.object({
  conversationId: Joi.string().trim().min(1).max(100).required()
});

export const conversationMessagesQuerySchema = Joi.object({
  limit: Joi.number()
    .integer()
    .min(1)
    .max(env.maxPageLimit)
    .default(env.defaultPageLimit),
  cursor: Joi.string().trim().min(1).max(512).optional()
});
