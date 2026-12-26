import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying additive Approval Matrix DDL...');

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ApprovalModule') THEN
        CREATE TYPE "ApprovalModule" AS ENUM ('QUOTATION', 'SALES_ORDER', 'DELIVERY_ORDER', 'TIMESHEET', 'INVOICE');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ApprovalApproverType') THEN
        CREATE TYPE "ApprovalApproverType" AS ENUM ('ROLE', 'USER');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ApprovalRequestStatus') THEN
        CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ApprovalStepStatus') THEN
        CREATE TYPE "ApprovalStepStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SKIPPED');
      END IF;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_approval_config" (
      "id" TEXT NOT NULL,
      "module" "ApprovalModule" NOT NULL,
      "is_active" BOOLEAN NOT NULL DEFAULT false,
      "allow_self_approval" BOOLEAN NOT NULL DEFAULT false,
      "updated_by" VARCHAR(120),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_approval_config_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "sys_approval_config_module_key"
      ON "sys_approval_config"("module");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_approval_config_step" (
      "id" TEXT NOT NULL,
      "config_id" TEXT NOT NULL,
      "step_order" INTEGER NOT NULL,
      "label" VARCHAR(120) NOT NULL,
      "approver_type" "ApprovalApproverType" NOT NULL DEFAULT 'ROLE',
      "role_id" TEXT,
      "user_id" TEXT,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_approval_config_step_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "sys_approval_config_step_config_id_fkey"
        FOREIGN KEY ("config_id") REFERENCES "sys_approval_config"("id")
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT "sys_approval_config_step_role_id_fkey"
        FOREIGN KEY ("role_id") REFERENCES "sys_role"("id")
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT "sys_approval_config_step_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "sys_user"("id")
        ON DELETE SET NULL ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_approval_cfg_step_order"
      ON "sys_approval_config_step"("config_id", "step_order");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_cfg_step_cfg"
      ON "sys_approval_config_step"("config_id");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_approval_request" (
      "id" TEXT NOT NULL,
      "module" "ApprovalModule" NOT NULL,
      "document_id" VARCHAR(64) NOT NULL,
      "document_no" VARCHAR(64) NOT NULL,
      "document_summary" VARCHAR(255) NOT NULL DEFAULT '',
      "submitted_by_id" VARCHAR(64),
      "submitted_by_name" VARCHAR(120) NOT NULL DEFAULT '',
      "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
      "current_step_order" INTEGER NOT NULL DEFAULT 1,
      "total_steps" INTEGER NOT NULL DEFAULT 1,
      "rejection_reason" TEXT NOT NULL DEFAULT '',
      "completed_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_approval_request_pkey" PRIMARY KEY ("id")
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_req_mod_doc_status"
      ON "sys_approval_request"("module", "document_id", "status");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_req_status_mod"
      ON "sys_approval_request"("status", "module");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_approval_request_step" (
      "id" TEXT NOT NULL,
      "request_id" TEXT NOT NULL,
      "step_order" INTEGER NOT NULL,
      "label" VARCHAR(120) NOT NULL,
      "approver_type" "ApprovalApproverType" NOT NULL DEFAULT 'ROLE',
      "role_id" VARCHAR(64),
      "role_name" VARCHAR(100),
      "user_id" VARCHAR(64),
      "user_name" VARCHAR(120),
      "status" "ApprovalStepStatus" NOT NULL DEFAULT 'PENDING',
      "acted_by_id" VARCHAR(64),
      "acted_by_name" VARCHAR(120),
      "acted_at" TIMESTAMP(3),
      "comment" TEXT NOT NULL DEFAULT '',
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_approval_request_step_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "sys_approval_request_step_request_id_fkey"
        FOREIGN KEY ("request_id") REFERENCES "sys_approval_request"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_approval_req_step_order"
      ON "sys_approval_request_step"("request_id", "step_order");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_req_step_req"
      ON "sys_approval_request_step"("request_id");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_req_step_role"
      ON "sys_approval_request_step"("status", "role_id");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_approval_req_step_user"
      ON "sys_approval_request_step"("status", "user_id");
  `);

  console.log('Approval Matrix DDL applied successfully!');
}

main()
  .catch((err) => {
    console.error('Failed to apply Approval DDL:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
