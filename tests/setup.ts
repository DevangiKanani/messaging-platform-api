import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../src/config/database';
import { MessageModel } from '../src/models/message.model';
import { WebhookEventModel } from '../src/models/webhookEvent.model';

beforeAll(async () => {
  const uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    throw new Error('TEST_MONGODB_URI is not set by Jest globalSetup');
  }

  await connectDatabase(uri);
  await Promise.all([MessageModel.syncIndexes(), WebhookEventModel.syncIndexes()]);
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({}))
  );
});

afterAll(async () => {
  await disconnectDatabase();
});
