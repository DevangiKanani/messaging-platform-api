import {
  WebhookEventDocument,
  WebhookEventModel,
  WebhookOutcome
} from '../models/webhookEvent.model';
import { MessageStatus, WebhookStatus } from '../utils/statusTransitions';

export interface CreatePendingEventInput {
  eventId: string;
  messageId: string;
  tenantId: string;
  status: WebhookStatus;
  occurredAt: Date;
}

export interface CreatePendingEventResult {
  created: boolean;
  event: WebhookEventDocument;
}

export interface UpdateOutcomeInput {
  outcome: WebhookOutcome;
  previousStatus: MessageStatus;
  resultingStatus: MessageStatus;
}

function isMongoDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export class WebhookEventRepository {
  async findByEventId(eventId: string): Promise<WebhookEventDocument | null> {
    return WebhookEventModel.findOne({ eventId }).exec();
  }

  async createPendingOrGetExisting(
    input: CreatePendingEventInput
  ): Promise<CreatePendingEventResult> {
    try {
      const event = await WebhookEventModel.create({
        eventId: input.eventId,
        messageId: input.messageId,
        tenantId: input.tenantId,
        status: input.status,
        occurredAt: input.occurredAt,
        outcome: WebhookOutcome.PENDING
      });
      return { created: true, event };
    } catch (err) {
      if (isMongoDuplicateKeyError(err)) {
        const existing = await this.findByEventId(input.eventId);
        if (existing) {
          return { created: false, event: existing };
        }
      }
      throw err;
    }
  }

  async markOutcome(
    eventId: string,
    input: UpdateOutcomeInput
  ): Promise<WebhookEventDocument | null> {
    return WebhookEventModel.findOneAndUpdate(
      { eventId },
      {
        $set: {
          outcome: input.outcome,
          previousStatus: input.previousStatus,
          resultingStatus: input.resultingStatus,
          processedAt: new Date()
        }
      },
      { new: true }
    ).exec();
  }
}
