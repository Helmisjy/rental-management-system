import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private static readonly KEEP_ALIVE_INTERVAL_MS = 4 * 60 * 1000;

  constructor() {
    super({
      transactionOptions: {
        maxWait: 20_000,
        timeout: 45_000,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    const maxAttempts = 3;
    let connected = false;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await this.$connect();
        this.logger.log('Connected to PostgreSQL (Supabase)');
        connected = true;
        break;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        this.logger.warn(
          `Database connect attempt ${attempt}/${maxAttempts} failed: ${message}`,
        );
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
        }
      }
    }
    if (!connected) {
      // Never crash API process on transient startup network blip — Prisma will lazy-reconnect on next query
      this.logger.error(
        'Initial DB connect timed out; server stays alive and will auto-reconnect on incoming requests.',
      );
    }

    // Light 4-minute heartbeat keeps Supabase PgBouncer TCP pool warm during idle periods
    this.keepAliveTimer = setInterval(() => {
      void this.$queryRaw`SELECT 1`.catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`DB keep-alive ping skipped/reconnecting: ${msg}`);
      });
    }, PrismaService.KEEP_ALIVE_INTERVAL_MS);
    this.keepAliveTimer.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.keepAliveTimer) {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    await this.$disconnect();
  }
}
