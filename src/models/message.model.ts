import mongoose, { Document, Schema } from 'mongoose';
import { MessageStatus } from '../utils/statusTransitions';

export interface StatusTimestamps {
  queuedAt: Date;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  failedAt?: Date;
}

export interface IMessage {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: MessageStatus;
  statusTimestamps: StatusTimestamps;
  lastEventOccurredAt?: Date;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDocument extends IMessage, Document {
  _id: mongoose.Types.ObjectId;
}

const statusTimestampsSchema = new Schema<StatusTimestamps>(
  {
    queuedAt: { type: Date, required: true },
    sentAt: { type: Date, required: false },
    deliveredAt: { type: Date, required: false },
    readAt: { type: Date, required: false },
    failedAt: { type: Date, required: false }
  },
  { _id: false }
);

const messageSchema = new Schema<MessageDocument>(
  {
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
    conversationId: {
      type: String,
      required: true,
      trim: true
    },
    to: {
      type: String,
      required: true,
      trim: true
    },
    text: {
      type: String,
      required: true,
      maxlength: 4096
    },
    status: {
      type: String,
      enum: Object.values(MessageStatus),
      required: true,
      default: MessageStatus.QUEUED
    },
    statusTimestamps: {
      type: statusTimestampsSchema,
      required: true
    },
    lastEventOccurredAt: {
      type: Date,
      required: false
    },
    version: {
      type: Number,
      required: true,
      default: 1
    }
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'messages'
  }
);

messageSchema.index({ messageId: 1 }, { unique: true, name: 'idx_message_id_unique' });
messageSchema.index(
  { tenantId: 1, messageId: 1 },
  { unique: true, name: 'idx_tenant_message_unique' }
);
messageSchema.index(
  { tenantId: 1, conversationId: 1, createdAt: 1, _id: 1 },
  { name: 'idx_tenant_conversation_chronological' }
);

export const MessageModel = mongoose.model<MessageDocument>('Message', messageSchema);
