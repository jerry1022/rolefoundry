import { createElement } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChallengePage } from "@/components/learning/interview-challenge";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { challenges, challengeFor, challengeHref } from "@/modules/learning/interview-challenges";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return challenges.map(({ slug }) => ({ slug }));
}

async function resolveChallenge({ params }: Props) {
  const item = challengeFor((await params).slug);
  if (!item || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return { item, canonical: publicSiteOrigin() + challengeHref(item) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { item, canonical } = await resolveChallenge(props);
  const title = `${item.topic} interview challenge in one minute`;
  const description = item.description;
  const image = { url: canonical + "share-card/", width: 1200, height: 630, alt: item.headline };
  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
export default async function Page(props: Props) {
  const { item, canonical } = await resolveChallenge(props);
  return createElement(ChallengePage, { key: item.slug, item, canonical });
}
