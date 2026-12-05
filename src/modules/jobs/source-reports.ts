import { z } from "zod";
import { publicEmployerCheckSchema } from "./employer-posting";

export const sourceReportReason = z.enum(["link-broken", "posting-closed", "details-mismatch"]);
export type SourceReportReason = z.infer<typeof sourceReportReason>;
export const sourceReportSubmission = z
  .object({ sourceId: z.uuid(), reason: sourceReportReason })
  .strict();
export const sourceReportReceipt = z.enum(["received", "already-reported"]);
export const sourceReportReview = z
  .object({
    sourceId: z.uuid(),
    latestReportAt: z.iso.datetime({ offset: true }),
  })
  .strict();
const count = z.number().int().nonnegative();
export const sourceReportQueue = z
  .array(
    sourceReportReview.extend({
      jobId: z.uuid(),
      title: z.string(),
      company: z.string(),
      sourceName: z.string(),
      publisher: z.string(),
      url: z.url({ protocol: /^https$/ }),
      freshness: z.enum(["current", "uncertain", "closed"]),
      lastValidatedAt: z.iso.datetime({ offset: true }).nullable(),
      employerCheck: publicEmployerCheckSchema.nullable(),
      counts: z.object({
        "link-broken": count,
        "posting-closed": count,
        "details-mismatch": count,
      }),
    }),
  )
  .max(30);

export type SourceReportGroup = z.infer<typeof sourceReportQueue>[number];
export interface SourceReportClient {
  report(
    jobId: string,
    sourceId: string,
    reason: SourceReportReason,
  ): Promise<z.infer<typeof sourceReportReceipt>>;
}
export interface SourceReportAdminClient {
  list(): Promise<SourceReportGroup[]>;
  review(input: z.infer<typeof sourceReportReview>): Promise<boolean>;
}
