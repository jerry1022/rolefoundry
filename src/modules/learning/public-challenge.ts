import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createElement, Fragment } from "react";
import { learningActivity } from "@/lib/public-discovery";
import { ChallengePage } from "@/components/learning/interview-challenge";
import { challenges as zh } from "@/lib/messages/zh-TW/challenges";
import { challenges as ja } from "@/lib/messages/ja/challenges";
import { warmup as warmupZh } from "@/lib/messages/zh-TW/warmup";
import { warmup as warmupJa } from "@/lib/messages/ja/warmup";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
import {
  challengeFor,
  challengeHref,
  challengePoster,
  type InterviewChallenge,
} from "./interview-challenges";

export type ChallengeProps = { params: Promise<{ slug: string; language?: string }> };
const previews = {
  "python-retries": {
    "zh-TW": [
      "Python 重試時，為什麼 0 會被覆蓋？",
      "找出 Python 匯入資料時的判斷錯誤，逐筆對照修正結果，再到 DeepLearning.AI 練習檔案處理。",
    ],
    ja: [
      "Python の再試行でなぜ 0 が消える？",
      "Python の取り込み処理を読み、修正前後の結果を1行ずつ比較。DeepLearning.AI でファイル処理を練習しましょう。",
    ],
  },
  "rag-citations": {
    "zh-TW": [
      "RAG 引對文件卻答錯，你先查哪裡？",
      "退貨期限是 14 天，助理卻說 30 天。選出你的第一步，讀解析，再到 DeepLearning.AI 練習 RAG 評估。",
    ],
    ja: [
      "RAG の出典は正しいのに答えが違う。何を調べる？",
      "返品期限は14日のはずが、AI の回答は30日。最初の確認手順を選んで解説を読み、DeepLearning.AI で RAG 評価を学びましょう。",
    ],
  },
  "prompt-testing": {
    "zh-TW": [
      "五題全對，提示詞可以上線了嗎？",
      "挑選一個能驗證提示詞改進的測試，看完解析再到 DeepLearning.AI 學習如何逐步調整提示詞。",
    ],
    ja: [
      "5件全問正解のプロンプトは実用に耐える？",
      "改善を確かめる方法を選んで解説を読み、DeepLearning.AI でプロンプトを繰り返し改善する方法を学びましょう。",
    ],
  },
  "llm-latency": {
    "zh-TW": [
      "吞吐量翻倍，使用者卻等更久",
      "你會讓這版 vLLM 設定上線嗎？用兩項指標做決策，再到 DeepLearning.AI 學習推論效能評估。",
    ],
    ja: [
      "処理量は2倍、待ち時間は増加。公開する？",
      "二つの指標から vLLM の設定変更を判断し、DeepLearning.AI で推論性能の評価方法を学びましょう。",
    ],
  },
} satisfies Record<InterviewChallenge["slug"], Record<"ja" | "zh-TW", [string, string]>>;

async function resolve({ params }: ChallengeProps) {
  const { slug, language } = await params;
  const item = challengeFor(slug);
  if (!item || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  const locale =
    language === undefined
      ? "en"
      : language === "zh-tw"
        ? "zh-TW"
        : language === "ja"
          ? "ja"
          : notFound();
  const origin = publicSiteOrigin();
  return { item, locale, origin, canonical: origin + challengeHref(item, locale) } as const;
}

export async function challengeMetadata(props: ChallengeProps) {
  return challengeDetails(await resolve(props));
}
function challengeDetails({
  item,
  locale,
  origin,
  canonical,
}: Awaited<ReturnType<typeof resolve>>) {
  const [title, description] =
    locale === "en"
      ? [`${item.topic} interview challenge in one minute`, item.description]
      : previews[item.slug][locale];
  const poster = locale === "en" ? null : challengePoster(item, locale, origin);
  const image = {
    url: origin + (poster ?? challengeHref(item) + "share-card/"),
    width: 1200,
    height: 630,
    alt: poster ? title : item.headline,
  };
  const languages = {
    en: origin + challengeHref(item),
    "zh-TW": origin + challengeHref(item, "zh-TW"),
    ja: origin + challengeHref(item, "ja"),
    "x-default": origin + challengeHref(item),
  };
  return {
    title,
    description,
    alternates: { canonical, languages },
    robots: { index: process.env.VERCEL_ENV !== "preview", follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: canonical,
      siteName: "RoleFoundry",
      images: [image],
      locale: { en: "en_US", "zh-TW": "zh_TW", ja: "ja_JP" }[locale],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  } satisfies Metadata;
}

export async function publicChallenge(props: ChallengeProps) {
  const info = await resolve(props);
  const { item, locale, origin } = info;
  const shared = locale === "zh-TW" ? warmupZh : warmupJa;
  const initial =
    locale === "en"
      ? undefined
      : {
          locale,
          messages: {
            ...(locale === "zh-TW" ? zh : ja),
            "Opens in a new tab": shared["Opens in a new tab"],
            "Try a related hands-on exercise": shared["Try a related hands-on exercise"],
          },
        };
  return createElement(
    Fragment,
    null,
    learningActivity(challengeDetails(info), locale, "Interview practice"),
    createElement(ChallengePage, { key: item.slug, item, origin, initial }),
  );
}
