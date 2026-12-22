/** Creates the Prisma client used by the server and the cleanup command. */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client.js';

export type { Prisma, PrismaClient } from './generated/client.js';

/**
 * Create a client with a bounded connection pool; executes no SQL yet.
 * Each caller owns its instance and must call $disconnect when finished.
 */
export function createPrisma(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('Set DATABASE_URL before starting Whenkin.');
  }
  const adapter = new PrismaPg(
    {
      connectionString,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      query_timeout: 15000,
    },
    {
      /* Log a safe message when an idle database connection fails. */
      onPoolError: () =>
        console.error(
          'A database connection was interrupted. The pool will reconnect when needed.',
        ),
    },
  );
  return new PrismaClient({ adapter });
}
