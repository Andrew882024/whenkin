/** Validates the retention policy and performs administrator-requested cleanup. */
import { createPrisma, type PrismaClient } from './db/client.js';
import { pathToFileURL } from 'node:url';
import { validateRetentionMonths } from '../shared/retention.js';
import { retentionCutoff, retentionMonths } from './shared/retention.js';

/**
 * Parse --months and --dry-run without opening a database connection.
 * Omitted months means load the saved policy; dry-run never persists a new policy.
 * @returns The optional month override and whether this invocation only previews deletion.
 */
export function cleanupOptions(args: string[]) {
  let months: number | undefined;
  let dryRun = false;
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === '--') {
      continue;
    }
    if (argument === '--dry-run' && !dryRun) {
      dryRun = true;
      continue;
    }
    if (
      argument === '--months' &&
      months === undefined &&
      /^[1-9]\d*$/.test(args[index + 1] || '')
    ) {
      months = validateRetentionMonths(Number(args[++index]));
      continue;
    }
    throw new Error('Use --dry-run and/or --months followed by a positive whole number.');
  }
  return { months, dryRun };
}

/**
 * Count (--dry-run) or delete events older than the retention policy. --months first saves a
 * new policy; a dry run never saves it. Foreign keys also delete each event's replies.
 * @returns The months tested and eligible count, or the number of deleted event rows.
 */
async function cleanup(prisma: PrismaClient, options: ReturnType<typeof cleanupOptions>) {
  const months = options.months ?? (await retentionMonths(prisma));
  const where = { created_at: { lte: retentionCutoff(new Date(), months) } };
  if (options.dryRun) {
    return { months, eligibleEvents: await prisma.events.count({ where }) };
  }
  const [, deleted] = await prisma.$transaction([
    prisma.event_retention_config.update({ where: { singleton: true }, data: { months } }),
    prisma.events.deleteMany({ where }),
  ]);
  return { deletedEvents: deleted.count };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let prisma: PrismaClient | undefined;
  try {
    const options = cleanupOptions(process.argv.slice(2));
    prisma = createPrisma();
    console.log(JSON.stringify(await cleanup(prisma, options)));
  } catch {
    console.error(
      'Cleanup did not finish. Check DATABASE_URL, migrations and the whole-number months ' +
        'parameter. No credentials were printed.',
    );
    process.exitCode = 1;
  } finally {
    await prisma?.$disconnect();
  }
}
