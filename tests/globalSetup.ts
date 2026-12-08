import { MongoMemoryServer } from 'mongodb-memory-server';

declare global {
  // eslint-disable-next-line no-var
  var __MONGO_SERVER__: MongoMemoryServer | undefined;
}

export default async function globalSetup(): Promise<void> {
  const mongoServer = await MongoMemoryServer.create();
  globalThis.__MONGO_SERVER__ = mongoServer;
  process.env.TEST_MONGODB_URI = mongoServer.getUri();
}
