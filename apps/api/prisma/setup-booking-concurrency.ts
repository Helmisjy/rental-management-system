import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log(
    'Applying Two-Layer Concurrency Hardening (btree_gist exclusion constraint + atomic DO sequence)...',
  );

  // 1. Enable btree_gist extension for combining equality (=) and date range overlap (&&)
  await prisma.$executeRawUnsafe(`
    CREATE EXTENSION IF NOT EXISTS btree_gist;
  `);

  // 2. Sanitize any legacy invalid date ranges (reserved_to < reserved_from)
  await prisma.$executeRawUnsafe(`
    UPDATE "ops_equipment_allocation"
    SET "reserved_to" = "reserved_from"
    WHERE "reserved_to" < "reserved_from";
  `);

  // 3. Deduplicate any pre-existing overlapping ACTIVE HARD_BOOKING / MAINTENANCE_BLOCK rows
  //    (keep earliest created row, release later overlapping duplicate so constraint attaches cleanly)
  const deduped = await prisma.$executeRawUnsafe(`
    UPDATE "ops_equipment_allocation" a
    SET
      "status" = 'RELEASED',
      "release_reason" = 'Deduplicated automatically before enabling concurrency exclusion constraint',
      "released_by" = 'System Migration'
    WHERE a."status" = 'ACTIVE'
      AND a."allocation_type" IN ('HARD_BOOKING', 'MAINTENANCE_BLOCK')
      AND EXISTS (
        SELECT 1
        FROM "ops_equipment_allocation" b
        WHERE b."id" <> a."id"
          AND b."equipment_id" = a."equipment_id"
          AND b."status" = 'ACTIVE'
          AND b."allocation_type" IN ('HARD_BOOKING', 'MAINTENANCE_BLOCK')
          AND daterange(b."reserved_from", b."reserved_to", '[]') && daterange(a."reserved_from", a."reserved_to", '[]')
          AND (b."created_at" < a."created_at" OR (b."created_at" = a."created_at" AND b."id" < a."id"))
      );
  `);

  // 4. Attach partial PostgreSQL Exclusion Constraint preventing overlapping HARD_BOOKING / MAINTENANCE_BLOCK
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'excl_alloc_no_overlapping_hard_block'
      ) THEN
        ALTER TABLE "ops_equipment_allocation"
        ADD CONSTRAINT "excl_alloc_no_overlapping_hard_block"
        EXCLUDE USING gist (
          "equipment_id" WITH =,
          daterange("reserved_from", "reserved_to", '[]') WITH &&
        )
        WHERE ("status" = 'ACTIVE' AND "allocation_type" IN ('HARD_BOOKING', 'MAINTENANCE_BLOCK'));
      END IF;
    END $$;
  `);

  // 5. Create Atomic Sequence for Delivery Order numbering (DO00001, DO00002, ...)
  await prisma.$executeRawUnsafe(`
    CREATE SEQUENCE IF NOT EXISTS "ops_do_no_seq" START WITH 1 INCREMENT BY 1;
  `);

  const maxRows = await prisma.$queryRawUnsafe<Array<{ max_num: number | null }>>(`
    SELECT MAX(CAST(SUBSTRING("do_no" FROM 3) AS INTEGER)) AS max_num
    FROM "ops_delivery_order"
    WHERE "do_no" ~ '^DO[0-9]+$';
  `);
  const maxNum = Number(maxRows[0]?.max_num ?? 0);
  if (maxNum > 0) {
    await prisma.$executeRawUnsafe(
      `SELECT setval('"ops_do_no_seq"', ${maxNum}, true);`,
    );
  } else {
    await prisma.$executeRawUnsafe(`SELECT setval('"ops_do_no_seq"', 1, false);`);
  }

  console.log(
    `Concurrency hardening applied! Deduplicated legacy conflicts=${deduped}, ops_do_no_seq synced at=${maxNum}`,
  );
}

main()
  .catch((err) => {
    console.error('Failed to apply concurrency hardening:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
