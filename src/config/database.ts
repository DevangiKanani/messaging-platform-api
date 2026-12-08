import mongoose from 'mongoose';
import { logger } from '../utils/logger';
import { env } from './env';

export interface DatabaseHealth {
  connected: boolean;
  latencyMs?: number;
}

export async function connectDatabase(uri: string = env.mongodbUri): Promise<void> {
  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000
  });

  logger.info(
    { database: mongoose.connection.name },
    'Database connected successfully'
  );
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}

export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { connected: false };
  }

  const startedAt = Date.now();
  try {
    await mongoose.connection.db.admin().ping();
    return {
      connected: true,
      latencyMs: Date.now() - startedAt
    };
  } catch {
    return { connected: false };
  }
}
