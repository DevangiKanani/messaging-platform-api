import { FilterQuery } from 'mongoose';
import { IMessage, MessageDocument, MessageModel } from '../models/message.model';
import { DecodedCursor, encodeCursor } from '../utils/cursor';
import {
  MessageStatus,
  StatusTimestampField,
  WebhookStatus
} from '../utils/statusTransitions';

export interface CreateMessageRecordInput {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  queuedAt: Date;
}

export interface ConversationQueryOptions {
  tenantId: string;
  conversationId: string;
  limit: number;
  cursor?: DecodedCursor;
}

export interface PaginatedMessagesResult {
  items: MessageDocument[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface AtomicStatusTransitionInput {
  messageId: string;
  targetStatus: WebhookStatus;
  allowedPreviousStatuses: MessageStatus[];
  timestampField: StatusTimestampField;
  occurredAt: Date;
}

export class MessageRepository {
  async create(input: CreateMessageRecordInput): Promise<MessageDocument> {
    return MessageModel.create({
      messageId: input.messageId,
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      to: input.to,
      text: input.text,
      status: MessageStatus.QUEUED,
      statusTimestamps: {
        queuedAt: input.queuedAt
      },
      version: 1
    });
  }

  async findByMessageId(messageId: string): Promise<MessageDocument | null> {
    return MessageModel.findOne({ messageId }).exec();
  }

  async findByTenantAndMessageId(
    tenantId: string,
    messageId: string
  ): Promise<MessageDocument | null> {
    return MessageModel.findOne({ tenantId, messageId }).exec();
  }

  async findConversationMessages(
    options: ConversationQueryOptions
  ): Promise<PaginatedMessagesResult> {
    const filter: FilterQuery<IMessage> = {
      tenantId: options.tenantId,
      conversationId: options.conversationId
    };

    if (options.cursor) {
      filter.$or = [
        { createdAt: { $gt: options.cursor.createdAt } },
        {
          createdAt: options.cursor.createdAt,
          _id: { $gt: options.cursor.id }
        }
      ];
    }

    const docs = await MessageModel.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .limit(options.limit + 1)
      .exec();

    const hasMore = docs.length > options.limit;
    const items = hasMore ? docs.slice(0, options.limit) : docs;
    const lastItem = items.length > 0 ? items[items.length - 1] : null;
    const nextCursor =
      hasMore && lastItem ? encodeCursor(lastItem.createdAt, lastItem._id.toString()) : null;

    return {
      items,
      hasMore,
      nextCursor
    };
  }

  async applyStatusTransition(
    input: AtomicStatusTransitionInput
  ): Promise<MessageDocument | null> {
    return MessageModel.findOneAndUpdate(
      {
        messageId: input.messageId,
        status: { $in: input.allowedPreviousStatuses }
      },
      {
        $set: {
          status: input.targetStatus,
          [`statusTimestamps.${input.timestampField}`]: input.occurredAt,
          lastEventOccurredAt: input.occurredAt
        },
        $inc: { version: 1 }
      },
      { new: true }
    ).exec();
  }
}
