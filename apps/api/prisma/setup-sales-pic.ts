import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying additive Sales PIC DDL & auto-matching backfill...');

  // 1. Add sales_pic_id to com_quotation
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "com_quotation"
    ADD COLUMN IF NOT EXISTS "sales_pic_id" TEXT;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'com_quotation_sales_pic_id_fkey'
      ) THEN
        ALTER TABLE "com_quotation"
        ADD CONSTRAINT "com_quotation_sales_pic_id_fkey"
        FOREIGN KEY ("sales_pic_id") REFERENCES "sys_user"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
      END IF;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_quotation_sales_pic"
      ON "com_quotation"("sales_pic_id");
  `);

  // 2. Add sales_pic_id to com_sales_order
  await prisma.$executeRawUnsafe(`
    ALTER TABLE "com_sales_order"
    ADD COLUMN IF NOT EXISTS "sales_pic_id" TEXT;
  `);

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'com_sales_order_sales_pic_id_fkey'
      ) THEN
        ALTER TABLE "com_sales_order"
        ADD CONSTRAINT "com_sales_order_sales_pic_id_fkey"
        FOREIGN KEY ("sales_pic_id") REFERENCES "sys_user"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
      END IF;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_so_sales_pic"
      ON "com_sales_order"("sales_pic_id");
  `);

  // 3. Auto-matching backfill: match created_by (case-insensitive) to sys_user.full_name
  const matchedQuots = await prisma.$executeRawUnsafe(`
    UPDATE "com_quotation" q
    SET "sales_pic_id" = u."id"
    FROM "sys_user" u
    WHERE q."sales_pic_id" IS NULL
      AND u."deleted_at" IS NULL
      AND LOWER(TRIM(q."created_by")) = LOWER(TRIM(u."full_name"));
  `);

  const matchedSosByCreator = await prisma.$executeRawUnsafe(`
    UPDATE "com_sales_order" so
    SET "sales_pic_id" = u."id"
    FROM "sys_user" u
    WHERE so."sales_pic_id" IS NULL
      AND u."deleted_at" IS NULL
      AND LOWER(TRIM(so."created_by")) = LOWER(TRIM(u."full_name"));
  `);

  // 4. Inherit SO sales_pic_id from source Quotation if still NULL
  const matchedSosByQuotation = await prisma.$executeRawUnsafe(`
    UPDATE "com_sales_order" so
    SET "sales_pic_id" = q."sales_pic_id"
    FROM "com_quotation" q
    WHERE so."sales_pic_id" IS NULL
      AND so."quotation_id" = q."id"
      AND q."sales_pic_id" IS NOT NULL;
  `);

  console.log(
    `Sales PIC DDL & backfill complete! Matched Quotations=${matchedQuots}, SOs(by createdBy)=${matchedSosByCreator}, SOs(by quotation)=${matchedSosByQuotation}`,
  );
}

main()
  .catch((err) => {
    console.error('Failed to apply Sales PIC DDL:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
