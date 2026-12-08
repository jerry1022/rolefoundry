import { z } from "zod";
import { jobDraftSchema } from "../jobs/model";

export const editorialDraftMaxBytes = 128 * 1024;

const packageSchema = z.object({
  reviewedDrafts: z
    .array(
      z.object({
        reviewId: z.uuid(),
        inspectedPreviewVersion: z.number().int().positive(),
        officialListing: z.url().max(2000),
        draft: jobDraftSchema,
      }),
    )
    .min(1)
    .max(50),
});

export function reviewedJobDraftFromPackage(
  bytes: Uint8Array,
  review: { id: string; previewVersion: number; sourceUrl: string; canonicalKey: string },
) {
  if (bytes.byteLength > editorialDraftMaxBytes) throw new Error("Invalid job draft package.");
  const packageData = packageSchema.parse(
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
  );
  const matches = packageData.reviewedDrafts.filter((entry) => entry.reviewId === review.id);
  if (matches.length !== 1) throw new Error("Invalid job draft package.");
  const [entry] = matches;
  if (
    entry.inspectedPreviewVersion !== review.previewVersion ||
    entry.officialListing !== review.sourceUrl ||
    entry.draft.canonicalKey !== review.canonicalKey
  )
    throw new Error("Invalid job draft package.");
  return entry.draft;
}
