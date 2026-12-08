import mongoose, { Document, Schema } from 'mongoose';
import { MessageStatus, WEBHOOK_STATUSES, WebhookStatus } from '../utils/statusTransitions';

export enum WebhookOutcome {
  PENDING = 'PENDING',
  APPLIED = 'APPLIED',
  IGNORED_OUT_OF_ORDER = 'IGNORED_OUT_OF_ORDER'
}

export interface IWebhookEvent {
  eventId: string;
  messageId: string;
  tenantId: string;
  status: WebhookStatus;
  occurredAt: Date;
  outcome: WebhookOutcome;
  previousStatus?: MessageStatus;
  resultingStatus?: MessageStatus;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebhookEventDocument extends IWebhookEvent, Document {
  _id: mongoose.Types.ObjectId;
}

const webhookEventSchema = new Schema<WebhookEventDocument>(
  {
    eventId: {
      type: String,
      required: true,
      trim: true
    },
    messageId: {
      type: String,
      required: true,
      trim: true
    },
    tenantId: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      enum: WEBHOOK_STATUSES,
      required: true
    },
    occurredAt: {
      type: Date,
      required: true
    },
    outcome: {
      type: String,
      enum: Object.values(WebhookOutcome),
      required: true,
      default: WebhookOutcome.PENDING
    },
    previousStatus: {
      type: String,
      enum: Object.values(MessageStatus),
      required: false
    },
    resultingStatus: {
      type: String,
      enum: Object.values(MessageStatus),
      required: false
    },
    processedAt: {
      type: Date,
      required: false
    }
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'webhook_events'
  }
);

webhookEventSchema.index({ eventId: 1 }, { unique: true, name: 'idx_event_id_unique' });
webhookEventSchema.index({ messageId: 1, createdAt: 1 }, { name: 'idx_webhook_message_id' });

export const WebhookEventModel = mongoose.model<WebhookEventDocument>(
  'WebhookEvent',
  webhookEventSchema
);
