import { createElement } from "react";
import { notFound } from "next/navigation";
import { LocalizedCareerHome } from "@/components/career/localized-home";
import { publicHomeMetadata } from "@/modules/jobs/home-metadata";
export function generateMetadata() {
  return process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true"
    ? publicHomeMetadata("zh-TW")
    : { robots: { index: false, follow: false } };
}
export default function Page() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(LocalizedCareerHome, { locale: "zh-TW" });
}
