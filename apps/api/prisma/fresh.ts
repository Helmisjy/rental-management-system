import { execSync } from 'node:child_process';
import path from 'node:path';

/**
 * Equivalent to Laravel's `php artisan migrate:fresh` (and `--seed`).
 *
 * Steps:
 * 1. Drops & recreates all tables from `prisma/schema.prisma` (`prisma db push --force-reset --accept-data-loss --skip-generate`)
 * 2. Re-attaches custom PostgreSQL concurrency objects (`btree_gist` exclusion constraint + `ops_do_no_seq` sequence reset to 1)
 * 3. Optionally runs clean bootstrap `prisma/seed.ts` when `--seed` flag is supplied
 */
const apiRoot = path.resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));
const shouldSeed = args.has('--seed');

function runStep(label: string, command: string): void {
  console.log(`\n==> ${label}`);
  execSync(command, {
    cwd: apiRoot,
    stdio: 'inherit',
    env: process.env,
  });
}

function getSafeDatabaseLabel(): string {
  const raw = process.env.DATABASE_URL;
  if (!raw) return '(DATABASE_URL from .env)';
  try {
    const parsed = new URL(raw);
    return `${parsed.hostname}:${parsed.port || '5432'}${parsed.pathname}`;
  } catch {
    return '(DATABASE_URL from .env)';
  }
}

function main(): void {
  console.log('==============================================================');
  console.log(
    shouldSeed
      ? '  ApexFleet RMS — DB FRESH + CLEAN SEED (migrate:fresh --seed)'
      : '  ApexFleet RMS — DB FRESH (migrate:fresh)',
  );
  console.log(`  Target DB : ${getSafeDatabaseLabel()}`);
  console.log('==============================================================');

  runStep(
    '1. Drop & recreate schema from prisma/schema.prisma',
    'pnpm exec prisma db push --force-reset --accept-data-loss --skip-generate',
  );

  runStep(
    '2. Re-attach PostgreSQL exclusion constraint & atomic DO sequence',
    'pnpm exec tsx prisma/setup-booking-concurrency.ts',
  );

  if (shouldSeed) {
    runStep(
      '3. Run clean bootstrap seed (UoM, Products, CoA, RBAC & Super Admin)',
      'pnpm exec tsx prisma/seed.ts',
    );
  }

  console.log('\n==============================================================');
  console.log(
    shouldSeed
      ? '  DONE! Database bersih & siap pakai (Admin, RBAC, UoM, Product, CoA).'
      : '  DONE! Database kosong & schema telah dibangun ulang dari nol.',
  );
  console.log('==============================================================\n');
}

main();
