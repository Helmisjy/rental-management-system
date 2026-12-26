import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface SendUserInviteMailInput {
  toEmail: string;
  fullName: string;
  roleName: string;
  invitedBy: string;
  inviteUrl: string;
  expiresAtIso: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  getSmtpConfigOrThrow(): {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
    appWebUrl: string;
  } {
    const host = this.configService.get<string>('SMTP_HOST')?.trim() ?? '';
    const portRaw = this.configService.get<string>('SMTP_PORT')?.trim() ?? '';
    const user = this.configService.get<string>('SMTP_USER')?.trim() ?? '';
    const pass = this.configService.get<string>('SMTP_PASS')?.trim() ?? '';
    const from =
      this.configService.get<string>('SMTP_FROM')?.trim() ||
      (user ? `ApexFleet RMS <${user}>` : '');
    const appWebUrl =
      this.configService.get<string>('APP_WEB_URL')?.trim()?.replace(/\/+$/, '') ||
      'http://localhost:3000';

    const missing: string[] = [];
    if (!host) missing.push('SMTP_HOST');
    if (!portRaw || Number.isNaN(Number(portRaw))) missing.push('SMTP_PORT');
    if (!user) missing.push('SMTP_USER');
    if (!pass) missing.push('SMTP_PASS');

    if (missing.length > 0) {
      throw new BadRequestException(
        `Konfigurasi SMTP belum lengkap di apps/api/.env (${missing.join(', ')}). Lengkapi kredensial SMTP terlebih dahulu sebelum mengirim undangan email.`,
      );
    }

    const port = Number(portRaw);
    const secureRaw = this.configService.get<string>('SMTP_SECURE')?.trim();
    const secure =
      secureRaw !== undefined && secureRaw !== ''
        ? secureRaw.toLowerCase() === 'true'
        : port === 465;

    return { host, port, secure, user, pass, from, appWebUrl };
  }

  async sendUserInviteEmail(input: SendUserInviteMailInput): Promise<void> {
    const cfg = this.getSmtpConfigOrThrow();

    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const subject = `Undangan Akun ApexFleet RMS — Aktivasi Akses (${input.roleName})`;
    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px; border-radius: 14px 14px 0 0;">
          <p style="margin: 0; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #94a3b8;">APEXFLEET RMS</p>
          <h1 style="margin: 6px 0 0; font-size: 20px; font-weight: 800;">Undangan Aktivasi Akun</h1>
        </div>
        <div style="border: 1px solid #e2e8f0; border-top: 0; padding: 24px; border-radius: 0 0 14px 14px; background: #ffffff;">
          <p style="margin-top: 0; font-size: 14px;">Halo <strong>${input.fullName}</strong>,</p>
          <p style="font-size: 14px; line-height: 1.6; color: #334155;">
            Anda diundang oleh <strong>${input.invitedBy}</strong> untuk bergabung ke sistem <strong>ApexFleet Heavy Equipment RMS</strong> dengan hak akses role <strong>${input.roleName}</strong>.
          </p>
          <p style="font-size: 13px; color: #475569;">
            Klik tombol di bawah ini untuk mengatur password akun Anda dan mulai mengakses sistem:
          </p>
          <div style="margin: 24px 0; text-align: center;">
            <a href="${input.inviteUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 13px; padding: 12px 24px; border-radius: 10px;">
              Aktivasi Akun &amp; Buat Password
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b; word-break: break-all;">
            Jika tombol tidak berfungsi, salin tautan berikut ke browser Anda:<br/>
            <a href="${input.inviteUrl}" style="color: #0369a1;">${input.inviteUrl}</a>
          </p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 11px; color: #94a3b8; margin: 0;">
            Tautan undangan ini berlaku hingga ${input.expiresAtIso.slice(0, 10)} (72 jam). Abaikan email ini jika Anda tidak merasa diundang.
          </p>
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: cfg.from,
        to: input.toEmail,
        subject,
        html,
      });
      this.logger.log(`Invite email sent via SMTP to ${input.toEmail}`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(`SMTP invite failed for ${input.toEmail}: ${msg}`);
      throw new BadRequestException(
        `Gagal mengirim email undangan melalui SMTP (${cfg.host}:${cfg.port}): ${msg}`,
      );
    }
  }
}
