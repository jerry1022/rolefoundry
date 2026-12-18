import { createElement } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PublicRoleWorkspace } from "@/components/jobs/public-role-entry";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { loadPublicRole, loadOpeningAlternatives } from "@/modules/jobs/public-role-loader";
import {
  discoverableOpening,
  hasRecentSourceValidation,
  preferredOpeningSource,
} from "@/modules/jobs/source-checks";
import { roleShareImage } from "@/modules/jobs/share-card";

// .ts deliberately keeps this live database page outside the static demo's .tsx-only export.
type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const job = await loadPublicRole((await params).id);
  if (!job) return { title: "Role unavailable", robots: { index: false, follow: true } };
  const url = `${publicSiteOrigin()}/roles/${job.id}/`;
  const title = `${job.title} at ${job.company}`,
    description = Array.from(job.summary.replace(/\s+/g, " ")).slice(0, 200).join("");
  const image = roleShareImage(job, url);
  const index = discoverableOpening(job, Date.now()) && process.env.VERCEL_ENV !== "preview";
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index, follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url,
      siteName: "RoleFoundry",
      ...(image && { images: [image] }),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image && { images: [image] }),
    },
  };
}
export default async function RolePage({ params }: Props) {
  const job = await loadPublicRole((await params).id);
  if (!job) notFound();
  const now = Date.now();
  const source = preferredOpeningSource(job.sources, now);
  return createElement(PublicRoleWorkspace, {
    job,
    opening: {
      alternatives: await loadOpeningAlternatives(job, now),
      sourceId: source.id,
      url: source.url,
      recentlyVerified: hasRecentSourceValidation([source], now),
    },
    shareUrl: `${publicSiteOrigin()}/roles/${job.id}/`,
  });
}
