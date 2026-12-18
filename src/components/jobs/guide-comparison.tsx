"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowUpRight, Copy, GitCompareArrows, Share2, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { maxComparedRoles } from "@/modules/jobs/comparison";
import {
  guideComparisonHref,
  shareGuideComparison,
  toggleGuidePick,
} from "@/modules/jobs/guide-comparison";
import styles from "./guide-comparison.module.css";

const en = {
  add: "Compare",
  chosen: "Selected",
  review: "Review picks",
  heading: "Compare your picks",
  full: "Remove a role to choose another.",
  note: "Choose two or three roles. Picks stay on this page when you change filters.",
  privacy:
    "The link opens the current postings in this language. It leaves out your filters and private notes.",
  open: "Compare in a new tab",
  copy: "Copy comparison link",
  copied: "Link copied",
  share: "Share",
  remove: "Remove",
  clear: "Clear picks",
  manual: "Copy the link below",
  label: "Public comparison link",
};
const zh: typeof en = {
  add: "加入比較",
  chosen: "已選取",
  review: "查看已選職缺",
  heading: "比較選取的職缺",
  full: "請先移除一筆，再選擇其他職缺。",
  note: "可選 2 至 3 筆職缺。切換篩選時，選取結果會保留在這一頁。",
  privacy: "連結會以目前的語言開啟最新職缺，不包含篩選條件或私人筆記。",
  open: "在新分頁比較",
  copy: "複製比較連結",
  copied: "已複製連結",
  share: "分享",
  remove: "移除",
  clear: "清除選取",
  manual: "請複製下方連結",
  label: "公開職缺比較連結",
};
const ja: typeof en = {
  add: "比較に追加",
  chosen: "選択済み",
  review: "選択した求人を見る",
  heading: "選んだ求人を比較",
  full: "別の求人を追加するには一つ外してください。",
  note: "2〜3件選べます。絞り込みを変えても、このページでは選択内容が残ります。",
  privacy:
    "リンクを開くと現在の言語で最新の求人を表示します。絞り込み条件や個人メモは含まれません。",
  open: "新しいタブで比較",
  copy: "比較リンクをコピー",
  copied: "リンクをコピーしました",
  share: "共有",
  remove: "外す",
  clear: "選択を解除",
  manual: "下のリンクをコピーしてください",
  label: "公開求人の比較リンク",
};
const labels = { en, "zh-TW": zh, ja };
type Job = {
  id: string;
  title: string;
  company: string;
  translatedTitle?: string;
  zhTitle?: string;
};
export function useGuideComparison(openings: Job[], locale: Locale) {
  const [ids, setIds] = useState<string[]>([]);
  const picked = ids.flatMap((id) => {
    const row = openings.find((job) => job.id === id);
    return row
      ? [
          {
            id,
            company: row.company,
            title: (locale === "zh-TW" && (row.zhTitle || row.translatedTitle)) || row.title,
          },
        ]
      : [];
  });
  return {
    locale,
    picked,
    copy: labels[locale],
    toggle: (id: string) =>
      setIds((prev) =>
        toggleGuidePick(
          prev.filter((key) => openings.some((job) => job.id === key)),
          id,
        ),
      ),
    clear: () => setIds([]),
  };
}
type Selection = ReturnType<typeof useGuideComparison>;
const anchor = "guide-comparison";

export function GuidePick({
  selection,
  id,
  title,
}: {
  selection: Selection;
  id: string;
  title: string;
}) {
  const { copy, picked, toggle } = selection;
  const chosen = picked.some((row) => row.id === id);
  const full = picked.length >= maxComparedRoles;
  return (
    <div className={styles.pick}>
      <button
        type="button"
        disabled={full && !chosen}
        aria-pressed={chosen}
        onClick={() => toggle(id)}
      >
        <GitCompareArrows size={15} aria-hidden="true" />
        {chosen ? copy.chosen : copy.add}
        <span className="sr-only"> · {title}</span>
      </button>
      {(chosen || full) && (
        <a href={"#" + anchor}>
          {copy.review} · {picked.length}/{maxComparedRoles}
        </a>
      )}
    </div>
  );
}

function ShareActions({ selection }: { selection: Selection }) {
  const { copy, picked, locale } = selection;
  const ids = picked.map((row) => row.id);
  const href = guideComparisonHref(ids, locale);
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  if (!href) return null;
  const url = shareGuideComparison(
    window.location.origin,
    process.env.NEXT_PUBLIC_BASE_PATH || "",
    ids,
    locale,
  );
  if (!url) return null;
  async function send(target: "copy" | "share", link: string) {
    setResult(null);
    try {
      if (target === "share") {
        await navigator.share({ title: copy.heading, url: link });
      } else {
        await navigator.clipboard.writeText(link);
        setResult("copied");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setResult("manual");
    }
  }
  return (
    <>
      <p>{copy.privacy}</p>
      <div className={styles.actions}>
        <Link
          className="button primary"
          href={href}
          prefetch={false}
          target="_blank"
          rel="noopener noreferrer"
        >
          {copy.open}
          <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <button type="button" className="button secondary" onClick={() => send("copy", url)}>
          <Copy size={15} aria-hidden="true" />
          {copy.copy}
        </button>
        {typeof navigator.share === "function" && (
          <button type="button" className="button secondary" onClick={() => send("share", url)}>
            <Share2 size={15} aria-hidden="true" />
            {copy.share}
          </button>
        )}
      </div>
      <span aria-live="polite">
        {result === "copied" ? copy.copied : result === "manual" ? copy.manual : null}
      </span>
      {result === "manual" && (
        <input
          className="text-input"
          type="text"
          readOnly
          aria-label={copy.label}
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
    </>
  );
}

export function GuideComparison({
  selection,
  children,
}: {
  selection: Selection;
  children?: ReactNode;
}) {
  const { copy, picked, locale, clear, toggle } = selection;
  if (!picked.length) return null;
  return (
    <section id={anchor} className={styles.panel} tabIndex={-1} aria-label={copy.heading}>
      <h2 aria-live="polite">
        {copy.heading} · {picked.length}/{maxComparedRoles}
      </h2>
      <p>{picked.length === maxComparedRoles ? copy.full : copy.note}</p>
      <div className={styles.items}>
        {picked.map((row) => (
          <button type="button" key={row.id} onClick={() => toggle(row.id)}>
            <span>
              <span className="sr-only">{copy.remove} · </span>
              {row.company} · {row.title}
            </span>
            <X size={15} aria-hidden="true" />
          </button>
        ))}
        <button className="text-link" type="button" onClick={clear}>
          {copy.clear}
        </button>
      </div>
      {picked.length >= 2 && (
        <>
          <ShareActions key={locale + picked.map((row) => row.id).join()} selection={selection} />
          {children}
        </>
      )}
    </section>
  );
}
