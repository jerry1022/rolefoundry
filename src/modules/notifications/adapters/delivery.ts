import "server-only";
import { z } from "zod";
import { applicationSmtp, smtpOutcome } from "../../platform/smtp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { digestMessage, digestSchema } from "../model";
import { radarDigestMatches, radarDigestSnapshot } from "../radar-matches";

export { smtpOutcome } from "../../platform/smtp";
export function notificationDelivery(client: SupabaseClient) {
  const c = applicationSmtp();
  if (!c) return null;
  const transport = c.transport;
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
      const snapshot = radarDigestSnapshot.parse(
        await rpc("notification_radar_snapshot", {}, signal),
      );
      for (const { ownerId, revision, matches } of radarDigestMatches(snapshot)) {
        if (signal.aborted) return 0;
        await rpc(
          "notification_radar_stage",
          { p_owner: ownerId, p_revision: revision, p_matches: matches },
          signal,
        );
      }
      await rpc("notification_prepare", {}, signal);
      const claim = await rpc("notification_claim_supported", { p_radar: true }, signal);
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
        outcome = Array.isArray(result.accepted)
          ? result.accepted.length === 1
            ? "accepted"
            : "retry"
          : "unknown";
      } catch (error) {
        outcome = smtpOutcome(error);
      }
      // After SMTP, persist even if the outer shutdown signal has fired.
      await rpc("notification_settle", { p_id: id, p_token: token, p_outcome: outcome });
      return 1;
    },
  };
}
