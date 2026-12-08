export default async function globalTeardown(): Promise<void> {
  if (globalThis.__MONGO_SERVER__) {
    await globalThis.__MONGO_SERVER__.stop();
  }
}
