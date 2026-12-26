import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying additive DDL for mst_equipment_document (PDF Vault)...');

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "mst_equipment_document" (
      "id" TEXT NOT NULL,
      "equipment_id" TEXT NOT NULL,
      "doc_type" VARCHAR(32) NOT NULL DEFAULT 'SIA',
      "title" VARCHAR(160) NOT NULL,
      "doc_number" VARCHAR(64) NOT NULL DEFAULT '',
      "issuer" VARCHAR(120) NOT NULL DEFAULT '',
      "expiry_date" DATE,
      "file_name" VARCHAR(255) NOT NULL,
      "mime_type" VARCHAR(64) NOT NULL DEFAULT 'application/pdf',
      "file_size" INTEGER NOT NULL,
      "file_data" BYTEA NOT NULL,
      "uploaded_by" VARCHAR(120) NOT NULL DEFAULT 'System',
      "deleted_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "mst_equipment_document_pkey" PRIMARY KEY ("id")
    );
  `);

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'mst_equipment_document_equipment_id_fkey'
      ) THEN
        ALTER TABLE "mst_equipment_document"
        ADD CONSTRAINT "mst_equipment_document_equipment_id_fkey"
        FOREIGN KEY ("equipment_id") REFERENCES "mst_equipment"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
      END IF;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_eqp_doc_equipment_del"
      ON "mst_equipment_document"("equipment_id", "deleted_at");
  `);

  console.log('mst_equipment_document DDL applied successfully!');
}

main()
  .catch((err) => {
    console.error('Failed to apply mst_equipment_document DDL:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
