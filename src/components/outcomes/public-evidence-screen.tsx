"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import type { PublicShareClient } from "@/modules/outcomes/ports";
import { publicTokenSchema, type PublicShare } from "@/modules/outcomes/sharing";
import { EvidenceView } from "./evidence-view";
import "./preparation.css";
export function PublicEvidenceScreen({ client }: { client: PublicShareClient }) {
  const { t, fmt } = useI18n();
  const [value, setValue] = useState<PublicShare | null>(null),
    [unavailable, setUnavailable] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    let live = true;
    const load = async () => {
      const stamp = ++generation.current;
      setValue(null);
      setUnavailable(false);
      const token = publicTokenSchema.safeParse(location.hash.slice(1));
      if (!token.success) {
        setUnavailable(true);
        return;
      }
      try {
        const result = await client.read(token.data);
        if (live && stamp === generation.current) setValue(result);
      } catch {
        if (live && stamp === generation.current) setUnavailable(true);
      }
    };
    void load();
    window.addEventListener("focus", load);
    window.addEventListener("hashchange", load);
    return () => {
      live = false;
      generation.current++;
      window.removeEventListener("focus", load);
      window.removeEventListener("hashchange", load);
    };
  }, [client]);
  return (
    <div className="preparation-workspace">
      <PageHeading
        eyebrow={t("Shared evidence")}
        title={value?.publicName || t("Shared evidence")}
        description={
          value
            ? `${value.title}${value.company ? ` · ${value.company}` : ""}`
            : t("Selected evidence shared by its owner.")
        }
      />
      {unavailable ? (
        <p className="notice" role="status">
          {t("This share is unavailable, expired or revoked.")}
        </p>
      ) : value ? (
        <section className="panel">
          <p className="muted">
            {t("Published {date}; expires {expiry}.", {
              date: fmt.date(value.publishedAt),
              expiry: fmt.date(value.expiresAt),
            })}
          </p>
          <p className="notice">
            {t(
              "Owner-selected, self-reported evidence. This page does not certify skills or employment history.",
            )}
          </p>
          <EvidenceView value={value} />
        </section>
      ) : (
        <p role="status">{t("Loading shared evidence…")}</p>
      )}
    </div>
  );
}
