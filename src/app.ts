import cors from 'cors';
import express, { Application } from 'express';
import helmet from 'helmet';
import { correlationIdMiddleware } from './middlewares/correlationId.middleware';
import {
  errorHandler,
  notFoundHandler
} from './middlewares/errorHandler.middleware';
import { requestLoggerMiddleware } from './middlewares/requestLogger.middleware';
import { createApiRouter } from './routes';

export function createApp(): Application {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors());
  app.use(correlationIdMiddleware);
  app.use(requestLoggerMiddleware);
  app.use(express.json({ limit: '100kb' }));

  app.use('/', createApiRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
