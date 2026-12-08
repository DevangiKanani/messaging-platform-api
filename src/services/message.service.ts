import crypto from 'crypto';
import { MessageDocument } from '../models/message.model';
import { MessageRepository } from '../repositories/message.repository';
import { AppError } from '../utils/appError';
import { decodeCursor } from '../utils/cursor';
import { logger } from '../utils/logger';
import { MessageStatus } from '../utils/statusTransitions';

export interface CreateMessageInput {
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
}

export interface ListConversationMessagesInput {
  tenantId: string;
  conversationId: string;
  limit: number;
  cursor?: string;
}

export interface MessageDto {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: MessageStatus;
  timestamps: {
    queuedAt: string;
    sentAt?: string;
    deliveredAt?: string;
    readAt?: string;
    failedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedMessagesResponse {
  items: MessageDto[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

function serializeMessage(doc: MessageDocument): MessageDto {
  const ts = doc.statusTimestamps;
  return {
    messageId: doc.messageId,
    tenantId: doc.tenantId,
    conversationId: doc.conversationId,
    to: doc.to,
    text: doc.text,
    status: doc.status,
    timestamps: {
      queuedAt: ts.queuedAt.toISOString(),
      ...(ts.sentAt ? { sentAt: ts.sentAt.toISOString() } : {}),
      ...(ts.deliveredAt ? { deliveredAt: ts.deliveredAt.toISOString() } : {}),
      ...(ts.readAt ? { readAt: ts.readAt.toISOString() } : {}),
      ...(ts.failedAt ? { failedAt: ts.failedAt.toISOString() } : {})
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString()
  };
}

export class MessageService {
  constructor(private readonly messageRepository: MessageRepository) {}

  async createMessage(
    input: CreateMessageInput,
    headerTenantId?: string,
    correlationId?: string
  ): Promise<MessageDto> {
    if (headerTenantId && headerTenantId !== input.tenantId) {
      throw AppError.forbidden(
        'Authenticated tenant header does not match payload tenantId',
        'TENANT_MISMATCH'
      );
    }

    const messageId = `msg_${crypto.randomUUID()}`;
    const queuedAt = new Date();

    const created = await this.messageRepository.create({
      messageId,
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      to: input.to,
      text: input.text,
      queuedAt
    });

    logger.info(
      {
        correlationId,
        tenantId: created.tenantId,
        conversationId: created.conversationId,
        messageId: created.messageId,
        status: created.status
      },
      'Message queued'
    );

    return serializeMessage(created);
  }

  async getMessageById(tenantId: string, messageId: string): Promise<MessageDto> {
    const message = await this.messageRepository.findByTenantAndMessageId(
      tenantId,
      messageId
    );

    if (!message) {
      throw AppError.notFound(`Message '${messageId}' not found`, 'MESSAGE_NOT_FOUND');
    }

    return serializeMessage(message);
  }

  async listConversationMessages(
    input: ListConversationMessagesInput
  ): Promise<PaginatedMessagesResponse> {
    const decodedCursor = input.cursor ? decodeCursor(input.cursor) : undefined;

    const result = await this.messageRepository.findConversationMessages({
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      limit: input.limit,
      cursor: decodedCursor
    });

    return {
      items: result.items.map(serializeMessage),
      pagination: {
        limit: input.limit,
        hasMore: result.hasMore,
        nextCursor: result.nextCursor
      }
    };
  }
}
