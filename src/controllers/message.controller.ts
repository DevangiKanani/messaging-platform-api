import { Request, Response } from 'express';
import { MessageService } from '../services/message.service';

export class MessageController {
  constructor(private readonly messageService: MessageService) {}

  createMessage = async (req: Request, res: Response): Promise<void> => {
    const message = await this.messageService.createMessage(
      req.body,
      req.tenantId,
      req.correlationId
    );

    res.status(201).json({
      success: true,
      data: message
    });
  };

  getMessageById = async (req: Request, res: Response): Promise<void> => {
    const message = await this.messageService.getMessageById(
      req.tenantId!,
      req.params.messageId
    );

    res.status(200).json({
      success: true,
      data: message
    });
  };

  listConversationMessages = async (req: Request, res: Response): Promise<void> => {
    const limit = Number(req.query.limit);
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;

    const result = await this.messageService.listConversationMessages({
      tenantId: req.tenantId!,
      conversationId: req.params.conversationId,
      limit,
      cursor
    });

    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination
    });
  };
}
