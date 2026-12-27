import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying additive DDL for sys_company_setting...');

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_company_setting" (
      "id" VARCHAR(32) NOT NULL DEFAULT 'default',
      "company_name" VARCHAR(180) NOT NULL DEFAULT 'PT APEXFLEET HEAVY EQUIPMENT',
      "short_name" VARCHAR(64) NOT NULL DEFAULT 'ApexFleet RMS',
      "tagline" VARCHAR(255) NOT NULL DEFAULT 'Heavy Equipment Rental, Crane & Industrial Fleet Solutions',
      "npwp" VARCHAR(64) NOT NULL DEFAULT '01.842.591.7-012.000',
      "address_line_1" VARCHAR(255) NOT NULL DEFAULT 'Jl. Jend. Sudirman Kav. 52–53, SCBD Lot 18',
      "address_line_2" VARCHAR(255) NOT NULL DEFAULT 'Kebayoran Baru, Jakarta Selatan 12190, Indonesia',
      "city" VARCHAR(80) NOT NULL DEFAULT 'Jakarta',
      "phone" VARCHAR(64) NOT NULL DEFAULT '+62 21 5150 8890',
      "email" VARCHAR(120) NOT NULL DEFAULT 'billing@apexfleet.co.id',
      "website" VARCHAR(120) NOT NULL DEFAULT 'www.apexfleet.co.id',
      "default_signatory_name" VARCHAR(120) NOT NULL DEFAULT 'Alex Morgan',
      "default_signatory_title" VARCHAR(120) NOT NULL DEFAULT 'Finance Controller',
      "bank_accounts" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "responsibility_templates" JSONB NOT NULL DEFAULT '[]'::jsonb,
      "condition_template" TEXT NOT NULL DEFAULT '',
      "logo_data" BYTEA,
      "logo_mime_type" VARCHAR(64),
      "logo_version" INTEGER NOT NULL DEFAULT 0,
      "favicon_data" BYTEA,
      "favicon_mime_type" VARCHAR(64),
      "favicon_version" INTEGER NOT NULL DEFAULT 0,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_company_setting_pkey" PRIMARY KEY ("id")
    );
  `);

  await prisma.$executeRawUnsafe(`
    ALTER TABLE "sys_company_setting"
    ADD COLUMN IF NOT EXISTS "condition_template" TEXT NOT NULL DEFAULT '';
  `);

  console.log('sys_company_setting DDL applied successfully!');
}

main()
  .catch((err) => {
    console.error('Failed to apply sys_company_setting DDL:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
