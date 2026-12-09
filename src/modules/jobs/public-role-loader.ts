import "server-only";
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
