import { createHash } from "node:crypto";
import { z } from "zod";
import { remoteOkText } from "../../../jobs/remoteok-text";
import { ImportFailure } from "../../model";
import type { CrawlAdapter, CrawledPosting } from "../model";
import { bounded, parseJson, text } from "./shared";

/** Reviewed public API notice, whitespace-normalized, on 2026-12-03. */
export const remoteOKLegalHash = "1701b2025cb4100e9e0e930f9fb4b8627351583d36184361c3a60fe6c5dba6af";
const postingSchema = z.object({
  id: z.union([z.string().regex(/^\d{1,20}$/), z.number().int().positive()]).transform(String),
  position: z.string(),
  company: z.string(),
  description: z.string(),
  location: z.string().nullish(),
  url: z.url().refine((value) => {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      u.hostname === "remoteok.com" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.search &&
      !u.hash &&
      /^\/remote-jobs\/[^/]+$/.test(u.pathname)
    );
  }),
});

/** The reviewed hash is deployment code, never a browser or feed input. */
export function createRemoteOKAdapter(reviewedLegalHash = remoteOKLegalHash): CrawlAdapter {
  return {
    id: "remoteok",
    parse(raw) {
      const listing = z.array(z.unknown()).min(1).safeParse(parseJson(raw));
      if (!listing.success) throw new ImportFailure("invalid-envelope");
      const metadata = z.object({ legal: z.string().min(1) }).safeParse(listing.data[0]);
      if (
        !metadata.success ||
        createHash("sha256")
          .update(metadata.data.legal.replace(/\s+/g, " ").trim())
          .digest("hex") !== reviewedLegalHash
      )
        throw new ImportFailure("invalid-envelope");
      const postings: CrawledPosting[] = [];
      for (const item of bounded(listing.data.slice(1)).items) {
        const parsed = postingSchema.safeParse(item);
        if (!parsed.success) continue;
        const d = parsed.data,
          title = text(remoteOkText(d.position)),
          company = text(remoteOkText(d.company));
        if (!title || !company) continue;
        postings.push({
          externalId: d.id,
          url: new URL(d.url).href,
          title,
          company,
          location: text(remoteOkText(d.location ?? "")),
          workplace: "Remote",
          // Keep application instructions on the original page; do not retain
          // the API's appended anti-spam tracking footer/IP-derived marker.
          descriptionHtml: remoteOkText(
            d.description.replace(/(?:<br\s*\/?>\s*){2}Please mention the word[\s\S]*$/i, ""),
          ),
          // This feed supplies numbers without currency/period: do not guess.
          salary: null,
        });
      }
      // This is a recent window, never the employer's complete job inventory.
      // A posting disappearing from it is not evidence that the job closed.
      return { postings, complete: false };
    },
  };
}
export const remoteOKAdapter = createRemoteOKAdapter();
