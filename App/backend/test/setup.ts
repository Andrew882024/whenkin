// Runs around every API test file: each test starts with no events, whatever the test before it
// left behind.
import { afterAll, beforeEach } from 'vitest';
import { prisma } from './api';

beforeEach(async () => {
  // Deleting events also deletes their windows, replies and availability (foreign key cascade).
  await prisma.events.deleteMany();
});

afterAll(() => prisma.$disconnect());
