"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { warmupPracticeReturnHref } from "@/modules/interview/practice-portfolio";
import { createCourseClient } from "@/modules/learning/adapters/http-client";
import { PageHeading } from "../ui/page-heading";
import { PracticeRelatedRoles } from "./practice-related-roles";
import { PracticeRoleRequirement } from "./practice-role-requirement";
import { RagPortfolioPath } from "./rag-portfolio-path";

const courses =
  process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? createCourseClient() : undefined;

export function PublicRagPortfolio({ canonical }: { canonical: string }) {
  const { t } = useI18n();
  const [share, setShare] = useState<"copied" | "manual" | null>(null);
  const shareInput = useRef<HTMLInputElement>(null);
  const [returnHash, setReturnHash] = useState("");
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED !== "true") return;
    const read = () => setReturnHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const returnToPractice = warmupPracticeReturnHref(returnHash);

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
      {courses && <PracticeRoleRequirement topic="rag" />}
      <RagPortfolioPath
        catalog={courses}
        standalone
        practiceReturn={returnToPractice ? { href: returnToPractice, hash: returnHash } : undefined}
      />
      {courses && (
        <>
          <p>
            <Link className="text-link" href="/courses/">
              {t("Course resources")}
            </Link>
          </p>
          <PracticeRelatedRoles skill="rag" />
        </>
      )}
    </div>
  );
}
