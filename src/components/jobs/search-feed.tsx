"use client";
import { Rss } from "lucide-react";
import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { JobQuery } from "@/modules/jobs/model";
import { jobFeedHref } from "@/modules/jobs/search-link";
import styles from "./search-feed.module.css";

export function SearchFeed({ query }: { query: JobQuery }) {
  const { t } = useI18n();
  const link = useRef<HTMLAnchorElement>(null);
  const [url, setUrl] = useState("");
  const [notice, setNotice] = useState<"copied" | "manual">();
  return (
    <details
      className={styles.feed}
      onToggle={(event) => {
        setNotice(undefined);
        setUrl(event.currentTarget.open ? (link.current?.href ?? "") : "");
      }}
    >
      <summary>
        <Rss aria-hidden="true" size={16} />
        {t("Follow new jobs via RSS")}
      </summary>
      <div>
        <p>
          {t(
            "Add this link to your feed reader to follow new jobs matching the applied filters. No account or email needed.",
          )}
        </p>
        <p>
          {t(
            "Your reader will see the search terms in this link. Remove personal details before subscribing.",
          )}
        </p>
        {url && (
          <label>
            {t("RSS subscription link")}
            <input
              className="text-input"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        )}
        <div className="button-row">
          {url && (
            <button
              className="button secondary"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setNotice("copied");
                } catch {
                  setNotice("manual");
                }
              }}
            >
              {t("Copy RSS link")}
            </button>
          )}
          <a
            className="text-link"
            ref={link}
            href={jobFeedHref(query)}
            rel="noreferrer noopener"
            target="_blank"
          >
            {t("Open job feed")}
            <span className="sr-only"> · {t("Opens in a new tab")}</span>
          </a>
        </div>
        {notice && (
          <p role="status">
            {notice === "copied"
              ? t("Feed link copied.")
              : t("Select the subscription link above and copy it manually.")}
          </p>
        )}
      </div>
    </details>
  );
}
