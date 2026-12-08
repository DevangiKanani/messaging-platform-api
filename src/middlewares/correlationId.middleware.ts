import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

export function correlationIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.header('x-correlation-id')?.trim();
  const correlationId = incoming && incoming.length > 0 ? incoming : crypto.randomUUID();

  req.correlationId = correlationId;
  res.setHeader('X-Correlation-Id', correlationId);
  next();
}
