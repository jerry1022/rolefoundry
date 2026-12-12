"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useI18n } from "@/lib/i18n";
import type { CatalogPage } from "@/modules/jobs/model";
import { openingAnchor } from "./catalog-return";

export function CatalogReturnTarget({
  page,
  busy,
  loadMore,
}: {
  page: CatalogPage;
  busy: boolean;
  loadMore: () => void;
}) {
  const { t } = useI18n();
  const [target, setTarget] = useState("");
  const notice = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const read = () => {
      const id = /^#opening-([0-9a-f-]{36})$/i.exec(location.hash)?.[1];
      setTarget(id && z.uuid().safeParse(id).success ? id.toLowerCase() : "");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [page]);

  const found = page.data.some(({ id }) => id === target);
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      const element = found ? document.getElementById(openingAnchor(target)) : notice.current;
      if (!element || location.hash.toLowerCase() !== "#" + openingAnchor(target)) return;
      // Leave focus alone when a visitor has already moved to another control.
      if (document.activeElement !== document.body && document.activeElement !== element) return;
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [target, found]);

  if (!target || found) return null;
  return (
    <div className="notice" ref={notice} tabIndex={-1}>
      <p role="status">
        {page.nextCursor
          ? t(
              "This opening is outside the loaded results. Check the next page without changing your filters.",
            )
          : t(
              "This opening is no longer in these results. Review your filters or check the original listing.",
            )}
      </p>
      {page.nextCursor && (
        <button className="button secondary" type="button" disabled={busy} onClick={loadMore}>
          {t("Check the next page")}
        </button>
      )}
    </div>
  );
}
