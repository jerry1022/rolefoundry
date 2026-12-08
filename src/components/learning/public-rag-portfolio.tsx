"use client";

import Link from "next/link";
import { Suspense, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { RagPortfolioRole } from "./rag-portfolio-role";
import { RagPortfolioPath } from "./rag-portfolio-path";

const courses = createCourseClient();

export function PublicRagPortfolio({ canonical }: { canonical: string }) {
  const { t } = useI18n();
  const [share, setShare] = useState<"copied" | "manual" | null>(null);
  const shareInput = useRef<HTMLInputElement>(null);

  async function copyProjectLink() {
    try {
      await navigator.clipboard.writeText(canonical);
      setShare("copied");
    } catch {
      setShare("manual");
      requestAnimationFrame(() => {
        shareInput.current?.focus();
        shareInput.current?.select();
      });
    }
  }

  return (
    <div className="learning-workspace">
      <PageHeading
        eyebrow={t("Learning path")}
        title={t("Build a RAG portfolio project")}
        description={t(
          "Build a document Q&A demo with citations. Use the same questions before and after reranking, then explain one failure in an interview.",
        )}
        action={
          <Link className="button secondary" href="/prepare/">
            {t("Application preparation")}
          </Link>
        }
      />
      <div className="learning-project-share">
        <button className="button secondary" type="button" onClick={() => void copyProjectLink()}>
          {t("Copy project link")}
        </button>
        {share === "copied" && <p role="status">{t("Project link copied.")}</p>}
        {share === "manual" && (
          <label>
            {t("Project link")}
            <input ref={shareInput} className="text-input" type="url" value={canonical} readOnly />
          </label>
        )}
      </div>
      <Suspense fallback={null}>
        <RagPortfolioRole />
      </Suspense>
      <RagPortfolioPath catalog={courses} standalone />
      <p>
        <Link className="text-link" href="/courses/">
          {t("Course resources")}
        </Link>
      </p>
      <PracticeRelatedRoles skill="rag" />
    </div>
  );
}
