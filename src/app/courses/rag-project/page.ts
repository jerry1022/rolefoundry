import type { Metadata } from "next";
import { createElement } from "react";
import { PublicRagPortfolio } from "@/components/learning/public-rag-portfolio";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { ragPortfolioPathHref } from "@/modules/learning/rag-portfolio-path";

const title = "RAG Portfolio Project";
const description =
  "Build a document Q&A work sample with three reviewed DeepLearning.AI lessons. Compare reranking results on six questions and prepare evidence for an AI interview.";
const canonical = publicSiteOrigin() + ragPortfolioPathHref;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { type: "website", title, description, url: canonical },
};

export default function RagPortfolioProjectPage() {
  return createElement(PublicRagPortfolio, { canonical });
}
