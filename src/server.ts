import http from 'http';
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { logger } from './utils/logger';

let server: http.Server | null = null;

async function bootstrap(): Promise<void> {
  await connectDatabase(env.mongodbUri);

  const app = createApp();
  server = app.listen(env.port, () => {
    logger.info({ port: env.port, env: env.nodeEnv }, 'HTTP server listening');
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Graceful shutdown initiated');

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server!.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

bootstrap().catch((err) => {
  logger.fatal(
    { errMessage: err instanceof Error ? err.message : String(err) },
    'Failed to start server'
  );
  process.exit(1);
});
