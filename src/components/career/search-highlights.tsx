import Link from "next/link";
import { ArrowUpRight, Banknote, Building2, Laptop, ScanSearch } from "lucide-react";
import { homeSearchTime, homeSearches, type HomeSearchCounts } from "@/modules/jobs/home-searches";

export function SearchHighlights({
  t,
  summary,
}: {
  t: (key: string) => string;
  summary?: HomeSearchCounts | null;
}) {
  const targets = [
    { key: "employer", label: t("Listed on employer sites"), Icon: Building2 },
    { key: "remote", label: t("Remote roles"), Icon: Laptop },
    { key: "pay", label: t("Salary published"), Icon: Banknote },
  ] as const;
  const choices = targets.filter((item) => !summary || summary.counts[item.key] > 0);
  if (!choices.length) return null;
  return (
    <nav className="search-highlights" aria-labelledby="recent-searches">
      <div>
        <ScanSearch size={21} aria-hidden="true" />
        <div>
          <strong id="recent-searches">{t("Sources checked in the last 7 days")}</strong>
          {summary && (
            <time dateTime={new Date(summary.asOf).toISOString()}>
              {homeSearchTime(summary.asOf)}
            </time>
          )}
        </div>
      </div>
      {choices.map(({ key, label, Icon }) => (
        <Link key={key} href={homeSearches[key]} prefetch={false}>
          <Icon aria-hidden="true" size={19} />
          <span>
            {summary && (
              <strong>
                {summary.partial && <span className="sr-only">{t("At least")} </span>}
                {summary.counts[key]}
                {summary.partial && <span aria-hidden="true">+</span>}
              </strong>
            )}
            <span>{label}</span>
          </span>
          <ArrowUpRight aria-hidden="true" size={16} />
        </Link>
      ))}
    </nav>
  );
}
