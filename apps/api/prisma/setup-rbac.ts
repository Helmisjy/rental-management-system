import { PrismaClient } from '@prisma/client';
import { ensureDefaultRbacSeed } from '../src/modules/auth/rbac-presets';

const prisma = new PrismaClient();

async function main() {
  console.log('Applying additive RBAC DDL (UserStatus, sys_role, sys_role_permission, sys_user)...');

  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'UserStatus') THEN
        CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INVITED', 'INACTIVE');
      END IF;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_role" (
      "id" TEXT NOT NULL,
      "code" VARCHAR(48) NOT NULL,
      "name" VARCHAR(100) NOT NULL,
      "description" VARCHAR(255) NOT NULL DEFAULT '',
      "is_system" BOOLEAN NOT NULL DEFAULT false,
      "is_active" BOOLEAN NOT NULL DEFAULT true,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_role_pkey" PRIMARY KEY ("id")
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "sys_role_code_key" ON "sys_role"("code");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sys_role_active" ON "sys_role"("is_active");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_role_permission" (
      "id" TEXT NOT NULL,
      "role_id" TEXT NOT NULL,
      "module" VARCHAR(48) NOT NULL,
      "action" VARCHAR(24) NOT NULL,
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_role_permission_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "sys_role_permission_role_id_fkey"
        FOREIGN KEY ("role_id") REFERENCES "sys_role"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_role_module_action"
      ON "sys_role_permission"("role_id", "module", "action");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_role_perm_role"
      ON "sys_role_permission"("role_id");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "sys_user" (
      "id" TEXT NOT NULL,
      "full_name" VARCHAR(120) NOT NULL,
      "email" VARCHAR(160) NOT NULL,
      "password_hash" VARCHAR(255),
      "job_title" VARCHAR(100) NOT NULL DEFAULT '',
      "department" VARCHAR(100) NOT NULL DEFAULT '',
      "role_id" TEXT NOT NULL,
      "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
      "invite_token_hash" VARCHAR(128),
      "invite_expires_at" TIMESTAMP(3),
      "invited_by" VARCHAR(120),
      "last_login_at" TIMESTAMP(3),
      "deleted_at" TIMESTAMP(3),
      "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "sys_user_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "sys_user_role_id_fkey"
        FOREIGN KEY ("role_id") REFERENCES "sys_role"("id")
        ON DELETE RESTRICT ON UPDATE CASCADE
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "sys_user_email_key" ON "sys_user"("email");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sys_user_role_status" ON "sys_user"("role_id", "status");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sys_user_invite_token" ON "sys_user"("invite_token_hash");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sys_user_deleted" ON "sys_user"("deleted_at");
  `);

  console.log('RBAC tables created/verified successfully!');
  console.log('Seeding 5 preset roles, permissions & default Super Admin...');
  await ensureDefaultRbacSeed(prisma);
  console.log('RBAC seed complete! Default Super Admin: admin@apexfleet.co.id / Admin123!');
}

main()
  .catch((err) => {
    console.error('Failed to apply RBAC DDL:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
