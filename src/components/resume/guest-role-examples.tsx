"use client";
import { useEffect, type RefObject } from "react";
import { useI18n } from "@/lib/i18n";
import type { SkillDictionary } from "@/modules/skills/model";
import type { CatalogClient } from "@/modules/jobs/ports";
import type { CatalogPage, PublishedJob } from "@/modules/jobs/model";
import { ExampleRoleSearch } from "./example-role-search";
import { GuardedLink, useNavigationCheck } from "../ui/navigation-guard";
import { RoleExampleReview } from "./role-example-review";

export function GuestRoleExamples({
  job,
  page,
  catalog,
  dictionary,
  dirty,
}: {
  job: PublishedJob | null;
  page: CatalogPage | null;
  catalog: Pick<CatalogClient, "list">;
  dictionary: SkillDictionary;
  dirty: RefObject<boolean>;
}) {
  const { t } = useI18n();
  useNavigationCheck(
    () => !dirty.current || window.confirm(t("Leave without keeping your local examples?")),
  );
  useEffect(() => {
    function leave(event: BeforeUnloadEvent) {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, []);
  if (!job)
    return (
      page && (
        <ExampleRoleSearch page={page} catalog={catalog} dictionary={dictionary} dirty={dirty} />
      )
    );
  return (
    <section
      className="panel"
      aria-label={t("Review examples without signing in")}
      style={{ overflowWrap: "anywhere" }}
    >
      <h2>{t("Review examples without signing in")}</h2>
      <p lang="en">
        {job.company} · {job.title}
      </p>
      <RoleExampleReview job={job} dictionary={dictionary} dirty={dirty} />
      <GuardedLink className="text-link" prefetch={false} href={`/roles/${job.id}/`}>
        {t("Review public role")}
      </GuardedLink>
    </section>
  );
}
