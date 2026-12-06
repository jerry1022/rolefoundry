"use client";

import { useI18n } from "@/lib/i18n";
import type { ApplicationInterviewLinks } from "@/modules/applications/model";
import { GuardedLink } from "../ui/navigation-guard";

export function ApplicationInterviewActions({ links }: { links?: ApplicationInterviewLinks }) {
  const { t } = useI18n();
  return (
    <>
      {links?.inProgressId && (
        <GuardedLink
          className="button secondary"
          prefetch={false}
          href={`/interviews/?session=${links.inProgressId}`}
        >
          {t("Continue mock interview")}
        </GuardedLink>
      )}
      {links?.reportId && (
        <GuardedLink
          className="text-link"
          prefetch={false}
          href={`/interviews/?session=${links.reportId}`}
        >
          {t("Open latest practice report")}
        </GuardedLink>
      )}
    </>
  );
}
