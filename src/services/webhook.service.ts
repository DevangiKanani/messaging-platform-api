import { WebhookOutcome } from '../models/webhookEvent.model';
import { MessageRepository } from '../repositories/message.repository';
import { WebhookEventRepository } from '../repositories/webhookEvent.repository';
import { AppError } from '../utils/appError';
import { logger } from '../utils/logger';
import {
  getAllowedPreviousStatuses,
  getStatusTimestampField,
  MessageStatus,
  WebhookStatus
} from '../utils/statusTransitions';

export interface ProcessWebhookInput {
  eventId: string;
  messageId: string;
  status: WebhookStatus;
  occurredAt: string;
}

export interface WebhookProcessingResult {
  eventId: string;
  messageId: string;
  status: WebhookStatus;
  duplicate: boolean;
  applied: boolean;
  outcome: WebhookOutcome;
  currentStatus: MessageStatus | null;
}

export class WebhookService {
  constructor(
    private readonly messageRepository: MessageRepository,
    private readonly webhookEventRepository: WebhookEventRepository
  ) {}

  async processProviderWebhook(
    input: ProcessWebhookInput,
    correlationId?: string
  ): Promise<WebhookProcessingResult> {
    const existingEvent = await this.webhookEventRepository.findByEventId(input.eventId);
    if (existingEvent) {
      logger.info(
        {
          correlationId,
          eventId: input.eventId,
          messageId: existingEvent.messageId,
          outcome: existingEvent.outcome
        },
        'Duplicate webhook event ignored idempotently'
      );

      return {
        eventId: existingEvent.eventId,
        messageId: existingEvent.messageId,
        status: existingEvent.status,
        duplicate: true,
        applied: false,
        outcome: existingEvent.outcome,
        currentStatus: existingEvent.resultingStatus ?? null
      };
    }

    const message = await this.messageRepository.findByMessageId(input.messageId);
    if (!message) {
      logger.warn(
        {
          correlationId,
          eventId: input.eventId,
          messageId: input.messageId,
          status: input.status
        },
        'Webhook received for unknown messageId'
      );
      throw AppError.notFound(
        `Message '${input.messageId}' not found`,
        'MESSAGE_NOT_FOUND'
      );
    }

    const occurredAtDate = new Date(input.occurredAt);
    const { created, event } = await this.webhookEventRepository.createPendingOrGetExisting({
      eventId: input.eventId,
      messageId: input.messageId,
      tenantId: message.tenantId,
      status: input.status,
      occurredAt: occurredAtDate
    });

    if (!created) {
      logger.info(
        {
          correlationId,
          eventId: input.eventId,
          messageId: event.messageId,
          outcome: event.outcome
        },
        'Concurrent duplicate webhook event ignored idempotently'
      );

      return {
        eventId: event.eventId,
        messageId: event.messageId,
        status: event.status,
        duplicate: true,
        applied: false,
        outcome: event.outcome,
        currentStatus: event.resultingStatus ?? null
      };
    }

    const allowedPreviousStatuses = getAllowedPreviousStatuses(input.status);
    const timestampField = getStatusTimestampField(input.status);

    const updatedMessage = await this.messageRepository.applyStatusTransition({
      messageId: input.messageId,
      targetStatus: input.status,
      allowedPreviousStatuses,
      timestampField,
      occurredAt: occurredAtDate
    });

    if (updatedMessage) {
      await this.webhookEventRepository.markOutcome(input.eventId, {
        outcome: WebhookOutcome.APPLIED,
        previousStatus: message.status,
        resultingStatus: updatedMessage.status
      });

      logger.info(
        {
          correlationId,
          tenantId: message.tenantId,
          eventId: input.eventId,
          messageId: input.messageId,
          previousStatus: message.status,
          resultingStatus: updatedMessage.status
        },
        'Webhook status transition applied'
      );

      return {
        eventId: input.eventId,
        messageId: input.messageId,
        status: input.status,
        duplicate: false,
        applied: true,
        outcome: WebhookOutcome.APPLIED,
        currentStatus: updatedMessage.status
      };
    }

    const latestMessage = await this.messageRepository.findByMessageId(input.messageId);
    const currentStatus = latestMessage ? latestMessage.status : message.status;

    await this.webhookEventRepository.markOutcome(input.eventId, {
      outcome: WebhookOutcome.IGNORED_OUT_OF_ORDER,
      previousStatus: currentStatus,
      resultingStatus: currentStatus
    });

    logger.warn(
      {
        correlationId,
        tenantId: message.tenantId,
        eventId: input.eventId,
        messageId: input.messageId,
        attemptedStatus: input.status,
        currentStatus
      },
      'Out-of-order or backward webhook transition ignored'
    );

    return {
      eventId: input.eventId,
      messageId: input.messageId,
      status: input.status,
      duplicate: false,
      applied: false,
      outcome: WebhookOutcome.IGNORED_OUT_OF_ORDER,
      currentStatus
    };
  }
}
