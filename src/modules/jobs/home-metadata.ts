import type { Metadata } from "next";
import type { Locale } from "../../lib/i18n";
import { homeLocalePaths } from "../../lib/home-locales";
import { publicSiteOrigin } from "./public-site";
const descriptions = {
  en: {
    title: "AI jobs, application preparation and mock interviews | RoleFoundry",
    description:
      "Explore sourced AI openings, compare your constraints and turn job descriptions into grounded application preparation and practice.",
  },
  "zh-TW": {
    title: "AI 職缺、履歷準備與模擬面試 | RoleFoundry",
    description:
      "瀏覽附來源的 AI 職缺，對照地點與個人條件，將職缺描述整理成申請準備、學習與面試練習行動。",
  },
  ja: {
    title: "AI求人・応募準備・模擬面接 | RoleFoundry",
    description:
      "出典付きのAI求人を確認し、勤務地や条件を比較。求人票から、事実に基づく応募準備と面接練習につなげます。",
  },
};
export function publicHomeMetadata(locale: Locale): Metadata {
  const origin = publicSiteOrigin(),
    url = origin + homeLocalePaths[locale],
    copy = descriptions[locale];
  const languages = Object.fromEntries(
    Object.entries(homeLocalePaths).map(([key, path]) => [key, origin + path]),
  );
  return {
    title: { absolute: copy.title },
    description: copy.description,
    alternates: { canonical: url, languages: { ...languages, "x-default": origin + "/" } },
    openGraph: {
      type: "website",
      siteName: "RoleFoundry",
      url,
      title: copy.title,
      description: copy.description,
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
    twitter: { card: "summary", title: copy.title, description: copy.description },
  };
}
