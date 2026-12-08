import { Request, Response } from 'express';
import { WebhookService } from '../services/webhook.service';

export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  handleProviderWebhook = async (req: Request, res: Response): Promise<void> => {
    const result = await this.webhookService.processProviderWebhook(
      req.body,
      req.correlationId
    );

    res.status(200).json({
      success: true,
      data: result
    });
  };
}
