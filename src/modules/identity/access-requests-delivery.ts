import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { applicationSmtp, smtpOutcome, type ApplicationSmtp } from "../platform/smtp";
import { accessInvitationMail, accessInvitationMessage } from "./access-requests";

/** The optional transport is supplied only by composition roots or isolated SMTP tests. */
export function accessInvitationDelivery(
  client: SupabaseClient,
  smtp: ApplicationSmtp | null = applicationSmtp(),
) {
  const rpc = async (name: string, args = {}, signal?: AbortSignal) => {
    const { data, error } = await client
      .rpc(name, args)
      .abortSignal(AbortSignal.any([AbortSignal.timeout(10000), ...(signal ? [signal] : [])]));
    if (error) throw Error("Access invitation storage unavailable.");
    return data;
  };
  return {
    async tick(signal: AbortSignal) {
      if (signal.aborted) return 0;
      // Retention also runs when outbound mail is disabled.
      await rpc("identity_access_request_prune", {}, signal);
      if (!smtp || signal.aborted) return 0;
      const claim = await rpc("identity_access_request_mail_claim", {}, signal);
      if (!claim || signal.aborted) return 0;
      const { id, token } = z.object({ id: z.uuid(), token: z.uuid() }).parse(claim);
      const raw = await rpc(
        "identity_access_request_mail_begin",
        { p_id: id, p_token: token },
        signal,
      );
      if (!raw || signal.aborted) return 0;
      const mail = accessInvitationMail.parse(raw);
      let outcome: "accepted" | "retry" | "unknown" = "unknown";
      try {
        const result = await smtp.transport.sendMail({
          from: { name: "RoleFoundry", address: smtp.from },
          to: mail.email,
          messageId: `<access-${id}@${new URL(smtp.origin).hostname}>`,
          ...accessInvitationMessage(mail, smtp.origin),
          signal,
        });
        outcome = Array.isArray(result.accepted)
          ? result.accepted.length === 1
            ? "accepted"
            : "retry"
          : "unknown";
      } catch (error) {
        outcome = smtpOutcome(error);
      }
      // Persist SMTP uncertainty/acceptance even after the hosted run's deadline fired.
      await rpc("identity_access_request_mail_settle", {
        p_id: id,
        p_token: token,
        p_outcome: outcome,
      });
      return 1;
    },
  };
}
