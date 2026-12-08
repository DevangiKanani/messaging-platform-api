import { Request } from 'express';
import pinoHttp from 'pino-http';
import { logger } from '../utils/logger';

export const requestLoggerMiddleware = pinoHttp({
  logger,
  genReqId: (req) => (req as Request).correlationId || 'unknown',
  customProps: (req) => {
    const expressReq = req as Request;
    return {
      correlationId: expressReq.correlationId,
      tenantId: expressReq.header('x-tenant-id') || undefined
    };
  },
  serializers: {
    req: (req) => ({
      method: req.method,
      url: req.url
    }),
    res: (res) => ({
      statusCode: res.statusCode
    })
  }
});
