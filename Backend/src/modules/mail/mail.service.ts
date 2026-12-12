import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import { AppError } from '../../common/errors/app-error';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * How a message was handled:
 * - 'smtp': handed to the configured SMTP server (SMTP_HOST is set).
 * - 'log':  no SMTP configured (local dev) — the message is only written to
 *           the server log, nothing leaves the machine.
 */
export type MailMode = 'smtp' | 'log';

/**
 * Thin wrapper over nodemailer. Configuration (all optional; see
 * .env.example): SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;
  readonly mode: MailMode;
  private readonly logBody: boolean;

  constructor(config: ConfigService) {
    this.logBody = config.get<string>('NODE_ENV') !== 'production';
    const host = config.get<string>('SMTP_HOST');
    this.from =
      config.get<string>('MAIL_FROM') || 'Talmyeda <no-reply@localhost>';

    if (host) {
      const port = Number(config.get<string>('SMTP_PORT') ?? 587);
      const user = config.get<string>('SMTP_USER');
      const pass = config.get<string>('SMTP_PASS');
      this.transporter = createTransport({
        host,
        port,
        secure: port === 465,
        auth: user ? { user, pass } : undefined,
        // Fail fast on a wrong host/port instead of hanging the request for ~2 min.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      });
      this.mode = 'smtp';
    } else {
      this.transporter = createTransport({ jsonTransport: true });
      this.mode = 'log';
      this.logger.warn(
        'SMTP_HOST is not set — emails are only logged, not delivered.',
      );
    }
  }

  async send(message: MailMessage): Promise<{ mode: MailMode }> {
    try {
      await this.transporter.sendMail({ from: this.from, ...message });
    } catch (err) {
      this.logger.error(
        `Failed to send mail to ${message.to}: ${(err as Error).message}`,
      );
      throw new AppError(
        'MAIL_SEND_FAILED',
        'Could not send the email. Check the SMTP settings.',
        HttpStatus.BAD_GATEWAY,
      );
    }
    if (this.mode === 'log') {
      // The body holds secret links (e.g. invitations), so outside development
      // only the recipient and subject are logged.
      const body = this.logBody ? `\n${message.text}` : '';
      this.logger.log(
        `[not delivered — SMTP_HOST unset] to=${message.to} subject="${message.subject}"${body}`,
      );
    }
    return { mode: this.mode };
  }
}
