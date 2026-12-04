import { createElement, cache } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { z } from "zod";
import { publicCatalogContext } from "@/modules/jobs/server";
import { ApplicationError } from "@/modules/platform/errors";
import { PublicRoleWorkspace } from "@/components/jobs/public-role-entry";
import { publicSiteOrigin } from "@/modules/jobs/public-site";

// .ts deliberately keeps this live database page outside the static demo's .tsx-only export.
const loadRole = cache(async (id: string) => {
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
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const job = await loadRole((await params).id);
  if (!job) return { title: "Role unavailable", robots: { index: false, follow: true } };
  const url = `${publicSiteOrigin()}/roles/${job.id}/`;
  const title = `${job.title} at ${job.company}`,
    description = Array.from(job.summary.replace(/\s+/g, " ")).slice(0, 200).join("");
  const index = job.sources.some((s) => !s.isDemo) && process.env.VERCEL_ENV !== "preview";
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: { type: "website", title, description, url, siteName: "RoleFoundry" },
    twitter: { card: "summary", title, description },
  };
}
export default async function RolePage({ params }: Props) {
  const job = await loadRole((await params).id);
  if (!job) notFound();
  return createElement(PublicRoleWorkspace, {
    job,
    shareUrl: `${publicSiteOrigin()}/roles/${job.id}/`,
  });
}
