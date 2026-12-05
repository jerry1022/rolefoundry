"use client";

import { msg, useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";

const statusLabels = {
  pending: msg("Employer posting check pending"),
  listed: msg("Posting found at the employer"),
  "not-listed": msg("Posting was not found at the employer"),
  unavailable: msg("Employer posting could not be checked"),
};

export function EmployerCheckStatus({
  check,
}: {
  check: NonNullable<PublishedJob["sources"][number]["employerCheck"]>;
}) {
  const { t, fmt } = useI18n();
  return (
    <p className={check.status === "not-listed" ? "notice" : "muted"}>
      {t(statusLabels[check.status])}
      {check.checkedAt && (
        <>
          {" "}
          · <time dateTime={check.checkedAt}>{fmt.date(check.checkedAt)}</time>
        </>
      )}
    </p>
  );
}
