import { Request, Response } from 'express';
import { HealthService } from '../services/health.service';

export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  getHealth = async (_req: Request, res: Response): Promise<void> => {
    const health = await this.healthService.getHealth();
    const httpStatus = health.status === 'ok' ? 200 : 503;

    res.status(httpStatus).json({
      success: health.status === 'ok',
      data: health
    });
  };
}
