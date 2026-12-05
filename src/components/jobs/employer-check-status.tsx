"use client";

import { useI18n } from "@/lib/i18n";
import type { z } from "zod";
import type { publicEmployerCheckSchema } from "@/modules/jobs/employer-posting";

import { employerStatusLabel } from "./employer-status-label";

export function EmployerCheckStatus({
  check,
}: {
  check: z.infer<typeof publicEmployerCheckSchema>;
}) {
  const { t, fmt } = useI18n();
  return (
    <p className={check.status === "not-listed" ? "notice" : "muted"}>
      {employerStatusLabel(check.status, t)}
      {check.checkedAt && (
        <>
          {" "}
          · <time dateTime={check.checkedAt}>{fmt.date(check.checkedAt)}</time>
        </>
      )}
    </p>
  );
}
