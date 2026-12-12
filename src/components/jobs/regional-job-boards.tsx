"use client";

import Link from "next/link";
import { ChevronDown, MapPin } from "lucide-react";
import { msg, useI18n } from "@/lib/i18n";
import { knownLocationMatches } from "@/modules/jobs/location";

const regions = [
  {
    heading: msg("Job boards covering Taiwan"),
    names: ["Taiwan", "Taipei"],
    cities: [
      "台北市",
      "臺北市",
      "新北市",
      "桃園市",
      "新竹市",
      "台中市",
      "臺中市",
      "台南市",
      "臺南市",
      "高雄市",
      "new taipei",
      "taoyuan",
      "hsinchu",
      "taichung",
      "tainan",
      "kaohsiung",
    ],
    boards: [
      {
        title: msg("104 AI jobs in Taipei"),
        taipeiOnly: true,
        href: "https://www.104.com.tw/jobs/search/?area=6001001000&keyword=AI",
      },
      {
        title: msg("104 AI software roles"),
        href: "https://www.104.com.tw/jobs/search/?jobcat=2007001000&keyword=AI",
      },
      {
        title: msg("104 AI marketing and project roles"),
        href: "https://www.104.com.tw/jobs/search/?jobcat=2004000000&keyword=AI",
      },
      { title: msg("Yourator AI jobs"), href: "https://www.yourator.co/events/-ai-jobs" },
      { title: msg("Cake AI jobs in Taiwan"), href: "https://www.cake.me/jobs/ai/in-Taiwan" },
      { title: msg("Appier careers"), href: "https://job-boards.greenhouse.io/appier" },
    ],
  },
  {
    heading: msg("Job boards covering Japan"),
    names: ["Japan", "Tokyo"],
    cities: [
      "東京都",
      "大阪",
      "京都",
      "福岡",
      "名古屋",
      "横浜",
      "osaka",
      "kyoto",
      "fukuoka",
      "nagoya",
      "yokohama",
    ],
    boards: [
      { title: msg("Japan Dev AI jobs"), href: "https://japan-dev.com/ai-jobs-in-japan" },
      {
        title: msg("TokyoDev machine learning jobs"),
        href: "https://www.tokyodev.com/jobs/machine-learning",
      },
      { title: msg("Woven by Toyota careers"), href: "https://woven.toyota/en/careers" },
      { title: msg("Appier careers"), href: "https://job-boards.greenhouse.io/appier" },
    ],
  },
  {
    heading: msg("Job boards covering Singapore"),
    names: ["Singapore"],
    cities: [],
    boards: [
      { title: msg("MyCareersFuture Singapore"), href: "https://www.mycareersfuture.gov.sg/" },
      { title: msg("GovTech Singapore careers"), href: "https://www.tech.gov.sg/careers/" },
    ],
  },
];

export function RegionalJobBoards({
  location,
  collapsible = false,
}: {
  location?: string;
  collapsible?: boolean;
}) {
  const { t } = useI18n();
  if (!location) return null;
  const city = location.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
  const matched = regions.filter(
    (region) =>
      region.cities.includes(city) ||
      region.names.some((name) => knownLocationMatches(location, name)),
  );
  if (!matched.length) return null;
  const showTaipei =
    ["臺北市", "台北市"].includes(city) ||
    (!city.startsWith("new taipei") &&
      (knownLocationMatches(city, "Taipei") || knownLocationMatches(city, "Taiwan")));
  const content = (
    <div className="regional-boards">
      <p className="muted">
        {t("These links open preset searches or careers pages. Your search terms stay here.")}
      </p>
      {matched.map(({ heading, boards }) => (
        <section className="section-block" aria-label={t(heading)} key={heading}>
          <h3>{t(heading)}</h3>
          <p>{t("Check the listing for location, language and application requirements.")}</p>
          <ul className="regional-boards-list">
            {boards
              .filter((board) => !("taipeiOnly" in board) || showTaipei)
              .map(({ title, href }) => (
                <li key={href}>
                  <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
                    {t(title)}
                    <span className="sr-only"> · {t("Opens in a new tab")}</span>
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ))}
      {process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" && (
        <div className="regional-prepare">
          <p>
            {t(
              "Found a role elsewhere? Paste the listing to prepare a checklist and practice without signing in.",
            )}
          </p>
          <Link
            className="button secondary"
            href="/prepare/"
            prefetch={false}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("Paste a job description")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </Link>
        </div>
      )}
    </div>
  );
  return collapsible ? (
    <details className="panel regional-options">
      <summary>
        <MapPin size={17} aria-hidden="true" />
        {t("More places to look for jobs in this region")}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {content}
    </details>
  ) : (
    content
  );
}
