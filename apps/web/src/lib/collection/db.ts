import 'server-only';

import { createPrismaClient } from '@brickcatalog/database/setup';

let client: ReturnType<typeof createPrismaClient> | undefined;

export function collectionDb() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }
  client ??= createPrismaClient(url);
  return client;
}
