"use client";
import { useStreamedI18n } from "@/lib/i18n";
import type { HomeSearchCounts } from "@/modules/jobs/home-searches";
import { SearchHighlights } from "./search-highlights";
export function InteractiveHighlights({ summary }: { summary?: HomeSearchCounts | null }) {
  const { t, locale } = useStreamedI18n();
  return <SearchHighlights t={t} locale={locale} summary={summary} />;
}
