// Runs around every API test file: each test starts with no events and the default 12-month
// retention policy, whatever the test before it left behind.
import { afterAll, beforeEach } from 'vitest';
import { prisma } from './api';

beforeEach(async () => {
  // Deleting events also deletes their windows, replies and availability (foreign key cascade).
  await prisma.events.deleteMany();
  await prisma.event_retention_config.upsert({
    where: { singleton: true },
    create: { singleton: true, months: 12 },
    update: { months: 12 },
  });
});

afterAll(() => prisma.$disconnect());
