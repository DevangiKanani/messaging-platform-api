import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { MessageModel } from '../models/message.model';
import { WebhookEventModel } from '../models/webhookEvent.model';
import { logger } from '../utils/logger';

async function runMigrations(): Promise<void> {
  await connectDatabase(env.mongodbUri);

  await MessageModel.createCollection();
  await WebhookEventModel.createCollection();

  const messageSynced = await MessageModel.syncIndexes();
  const webhookSynced = await WebhookEventModel.syncIndexes();

  logger.info(
    {
      messageIndexesDropped: messageSynced,
      webhookIndexesDropped: webhookSynced
    },
    'MongoDB collections and indexes synchronized successfully'
  );
}

runMigrations()
  .then(async () => {
    await disconnectDatabase();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error(
      { errMessage: err instanceof Error ? err.message : String(err) },
      'Database migration failed'
    );
    await disconnectDatabase();
    process.exit(1);
  });
