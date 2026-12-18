import "server-only";
import type { PublishedJob } from "./model";
import { hasUsablePublicSource } from "./source-checks";
import { openingAlternatives } from "./opening-alternatives";
import { cache } from "react";
import { connection } from "next/server";
import { z } from "zod";
import { ApplicationError } from "../platform/errors";
import { publicCatalogContext } from "./server";

export const loadPublicRole = cache(async (id: string) => {
  await connection();
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true" || !z.uuid().safeParse(id).success)
    return null;
  try {
    const job = await publicCatalogContext().find(id.toLowerCase());
    if (job.expiresAt && Date.parse(job.expiresAt) <= Date.now()) return null;
    return job;
  } catch (e) {
    if (e instanceof ApplicationError && e.code === "RF_NOT_FOUND") return null;
    throw e;
  }
});

/** An optional projection failure must not prevent access to a saved role. */
export async function loadOpeningAlternatives(job: PublishedJob, now: number) {
  if (job.sources.some((source) => source.isDemo) || hasUsablePublicSource(job, now)) return;
  try {
    const snapshot = await publicCatalogContext().directory();
    return openingAlternatives(job, snapshot?.data ?? [], now);
  } catch {
    return [];
  }
}
