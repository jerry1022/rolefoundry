"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpToLine, ListFilter, Search, SlidersHorizontal, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import styles from "./catalog-jump.module.css";

export function CatalogJump({ openFilters }: { openFilters: () => void }) {
  const { t } = useI18n();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const host = document.getElementById("catalog-mobile-tools");
    const tools = document.getElementById("catalog-results-tools");
    if (!host || !tools) return;
    const mobile = window.matchMedia("(max-width: 760px)");
    // A jump can move the entire results toolbar from above to below the viewport
    // without an intersection event, particularly when filters expand.
    let shown = false;
    const sync = () => {
      const show = mobile.matches && tools.getBoundingClientRect().bottom <= 0;
      if (show === shown) return;
      shown = show;
      if (!show) setOpen(false);
      setSlot(show ? host : null);
    };
    const resize = new ResizeObserver(sync);
    const watch = () => {
      window.removeEventListener("scroll", sync);
      resize.disconnect();
      if (mobile.matches) {
        window.addEventListener("scroll", sync, { passive: true });
        resize.observe(tools.parentElement ?? tools);
      }
      sync();
    };
    watch();
    mobile.addEventListener("change", watch);
    return () => {
      window.removeEventListener("scroll", sync);
      resize.disconnect();
      mobile.removeEventListener("change", watch);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  function jump(target: string) {
    setOpen(false);
    const element = document.getElementById(target);
    element?.focus({ preventScroll: true });
    element?.scrollIntoView({ block: "start" });
  }

  if (!slot) return null;
  return createPortal(
    <div
      ref={root}
      className={styles.root}
      onKeyDown={(event) => {
        if (!open) return;
        if (event.key === "Escape") {
          event.stopPropagation();
          setOpen(false);
          button.current?.focus({ preventScroll: true });
        } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          const options = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "div > button:not([aria-expanded])",
            ),
          );
          const index = options.findIndex((option) => option === document.activeElement);
          const next =
            event.key === "ArrowDown" ? index + 1 : index <= 0 ? options.length - 1 : index - 1;
          options[next % options.length]?.focus({ preventScroll: true });
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.trigger}
        aria-label={t("Job search shortcuts")}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {open ? <X size={20} aria-hidden="true" /> : <ListFilter size={20} aria-hidden="true" />}
      </button>
      <div id={id} className={styles.choices} hidden={!open}>
        <button type="button" onClick={() => jump("catalog-keyword")}>
          <Search size={17} aria-hidden="true" />
          {t("Search jobs")}
        </button>
        <button
          type="button"
          onClick={() => {
            openFilters();
            jump("catalog-filters");
          }}
        >
          <SlidersHorizontal size={17} aria-hidden="true" />
          {t("Filters and sorting")}
        </button>
        <button type="button" onClick={() => jump("catalog-result-count")}>
          <ArrowUpToLine size={17} aria-hidden="true" />
          {t("Back to job results")}
        </button>
      </div>
    </div>,
    slot,
  );
}
