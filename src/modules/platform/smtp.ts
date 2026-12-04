import "server-only";
import { z } from "zod";
import { createTransport, type Transporter } from "nodemailer";

export type ApplicationSmtp = {
  transport: Pick<Transporter, "sendMail">;
  from: string;
  origin: string;
};
/** Only failures known to precede SMTP DATA may be retried automatically. */
export function smtpOutcome(error: unknown): "retry" | "unknown" {
  const e = error as { command?: string; code?: string } | undefined;
  return e &&
    (["CONN", "AUTH", "EHLO", "STARTTLS", "MAIL FROM", "RCPT TO"].includes(e.command ?? "") ||
      e.code === "EDNS")
    ? "retry"
    : "unknown";
}
export function applicationSmtp(): ApplicationSmtp | null {
  if (process.env.ROLEFOUNDRY_NOTIFICATIONS_ENABLED !== "true") return null;
  const config = z
    .object({
      host: z.string().min(1),
      port: z.coerce.number().refine((p) => p === 587 || p === 465),
      user: z.string().min(1),
      pass: z.string().min(1),
      from: z.email(),
      origin: z.url().refine((v) => new URL(v).protocol === "https:" && new URL(v).origin === v),
    })
    .safeParse({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 587,
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
      from: process.env.SMTP_FROM,
      origin: process.env.ROLEFOUNDRY_APP_ORIGIN,
    });
  if (!config.success)
    throw Error("Notification SMTP configuration is invalid; no credentials are printed.");
  const c = config.data;
  return {
    from: c.from,
    origin: c.origin,
    transport: createTransport({
      host: c.host,
      port: c.port,
      secure: c.port === 465,
      requireTLS: true,
      auth: { user: c.user, pass: c.pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 30000,
      logger: false,
      debug: false,
      disableFileAccess: true,
      disableUrlAccess: true,
    }),
  };
}
