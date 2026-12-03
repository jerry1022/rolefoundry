import "server-only";
import { z } from "zod";
import { createTransport } from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { digestMessage, digestSchema } from "../model";

/** Only failures known to precede SMTP DATA may be retried automatically. */
export function smtpOutcome(error: unknown): "retry" | "unknown" {
  const e = error as { command?: string; code?: string } | undefined;
  return e &&
    (["CONN", "AUTH", "EHLO", "STARTTLS", "MAIL FROM", "RCPT TO"].includes(e.command ?? "") ||
      e.code === "EDNS")
    ? "retry"
    : "unknown";
}
export function notificationDelivery(client: SupabaseClient) {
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
  const transport = createTransport({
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
  });
  const rpc = async (name: string, args = {}, signal?: AbortSignal) => {
    const { data, error } = await client
      .rpc(name, args)
      .abortSignal(AbortSignal.any([AbortSignal.timeout(10000), ...(signal ? [signal] : [])]));
    if (error) throw Error("Notification storage unavailable.");
    return data;
  };
  return {
    async tick(signal: AbortSignal) {
      if (signal.aborted) return 0;
      await rpc("notification_prepare", {}, signal);
      const claim = await rpc("notification_claim", {}, signal);
      if (!claim || signal.aborted) return 0;
      const { id, token } = z.object({ id: z.uuid(), token: z.uuid() }).parse(claim);
      const raw = await rpc("notification_begin", { p_id: id, p_token: token }, signal);
      if (!raw || signal.aborted) return 0;
      const digest = digestSchema.parse(raw);
      let outcome: "accepted" | "retry" | "unknown" = "unknown";
      try {
        const result = await transport.sendMail({
          from: { name: "RoleFoundry", address: c.from },
          to: digest.email,
          messageId: `<${id}@${new URL(c.origin).hostname}>`,
          ...digestMessage(digest, c.origin),
          signal,
        });
        outcome = result.accepted.length === 1 ? "accepted" : "retry";
      } catch (error) {
        outcome = smtpOutcome(error);
      }
      // After SMTP, persist even if the outer shutdown signal has fired.
      await rpc("notification_settle", { p_id: id, p_token: token, p_outcome: outcome });
      return 1;
    },
  };
}
