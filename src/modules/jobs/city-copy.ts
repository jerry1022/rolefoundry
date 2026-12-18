import type { Locale } from "@/lib/i18n";
import { cityNames, type JobCity } from "./city-guide";

export function cityCopy(city: JobCity, locale: Locale) {
  const name = cityNames[city][locale];
  if (locale === "zh-TW")
    return {
      title: `${name} AI 職缺`,
      description: `比較${name}的 AI 職缺與必備技能，挑選一項工作要求練習面試，並用 DeepLearning.AI 課程補強。`,
      guides: "城市求職指南",
      all: "全部技能",
      skill: "依必備技能篩選",
      evidence:
        "僅列出近七天內通過來源驗證，且在雇主招募頁找到的職缺。多地職缺可能同時列在兩個城市。",
      count: (jobs: number, companies: number) => `${companies} 家公司 · ${jobs} 個職缺`,
      practice: "練習這項要求",
      other: "查看職缺",
      checked: "雇主刊登查核",
      prepare: "從一項必備技能開始",
      exercise: "作品集練習",
      study: "前往 DeepLearning.AI",
      follow: "追蹤這組職缺",
      radar: "在求職雷達預覽",
      search: "開啟職缺搜尋",
      full: `查看所有${name}職缺`,
      empty: "目前沒有符合查核條件的職缺。你可以追蹤新職缺，或放寬條件。",
      partial: "僅載入部分職缺，數量只計算下方清單。",
      problem: "暫時無法載入職缺，請稍後再試。",
      share: "分享城市指南",
      copied: "已複製連結",
      minute: "分鐘",
      lesson: "建議單元",
    };
  if (locale === "ja")
    return {
      title: `${name}のAI求人`,
      description: `${name}のAI求人に必要なスキルを比較し、募集要件に沿って面接を練習できます。関連するDeepLearning.AIの講座も紹介します。`,
      guides: "都市別の求人ガイド",
      all: "すべてのスキル",
      skill: "必須スキルで絞り込む",
      evidence:
        "過去7日以内に情報源と企業の採用ページの両方で確認できた求人です。勤務地が複数ある場合は両都市に掲載されます。",
      count: (jobs: number, companies: number) => `${companies}社 · ${jobs}件の求人`,
      practice: "この要件で面接練習",
      other: "求人を見る",
      checked: "企業の掲載確認日",
      prepare: "必須スキルを一つ選んで学ぶ",
      exercise: "ポートフォリオ課題",
      study: "DeepLearning.AIで学ぶ",
      follow: "この条件で求人を追跡",
      radar: "求人レーダーで確認",
      search: "求人検索を開く",
      full: `${name}の求人をすべて見る`,
      empty: "現在、確認条件を満たす求人はありません。新着求人を購読するか、条件を広げてください。",
      partial: "一部の求人だけを読み込みました。件数は表示中の求人に限ります。",
      problem: "求人を読み込めませんでした。しばらくしてからもう一度お試しください。",
      share: "都市ガイドを共有",
      copied: "リンクをコピーしました",
      minute: "分",
      lesson: "おすすめのレッスン",
    };
  return {
    title: `AI jobs in ${name}`,
    description: `Compare required skills for AI jobs in ${name}, practice an interview question from a real requirement and find a matching DeepLearning.AI course.`,
    guides: "City job guides",
    all: "All skills",
    skill: "Filter by required skill",
    evidence:
      "Both the source and the employer’s listing were checked in the last seven days. A role with multiple locations can appear in both cities.",
    count: (jobs: number, companies: number) =>
      `${companies} ${companies === 1 ? "employer" : "employers"} · ${jobs} ${jobs === 1 ? "job" : "jobs"}`,
    practice: "Practice this requirement",
    other: "View role",
    checked: "Employer listing checked",
    prepare: "Start with one required skill",
    exercise: "Portfolio exercise",
    study: "Study on DeepLearning.AI",
    follow: "Follow this search",
    radar: "Preview in job radar",
    search: "Open job search",
    full: `Browse all jobs in ${name}`,
    empty: "No roles meet both checks right now. Follow this search or browse the wider catalog.",
    partial: "Only part of the catalog loaded. Counts cover the jobs shown here.",
    problem: "Jobs could not load. Please try again later.",
    share: "Share city guide",
    copied: "Link copied",
    minute: "min",
    lesson: "Suggested lesson",
  };
}
