"use client";

import { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { PublishedJob } from "@/modules/jobs/model";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import {
  useBrowserRoles,
  browserRoleLimit,
  browserListHash,
  keepBrowserRole,
  forgetBrowserRole,
} from "./browser-roles";
import styles from "./browser-role-list.module.css";

export function BrowserSaveOffer({
  job,
  onShow,
  fromPractice,
}: {
  job: PublishedJob;
  onShow?: () => void;
  fromPractice?: boolean;
}) {
  const { t, locale } = useI18n();
  const roles = useBrowserRoles();
  const current = roles.find((row) => row.id === job.id);
  const [failed, setFailed] = useState(false);
  const full = !current && roles.length >= browserRoleLimit;
  const action = () => {
    if (
      (current?.progress || current?.checklist) &&
      !window.confirm(
        current.checklist
          ? t("Remove this role, its checklist and any application progress from this browser?")
          : t("Remove this role and its application progress from this browser?"),
      )
    )
      return;
    setFailed(!(current ? forgetBrowserRole(job.id) : keepBrowserRole(job)));
  };
  return (
    <div className={styles.offer}>
      <p>
        {t(
          "Anyone using this browser can see these saved roles. They stay separate from your account.",
        )}
      </p>
      <p role="status">
        {current
          ? t("Saved in this browser.")
          : full
            ? t("Your browser list is full. Remove a role before saving another.")
            : null}
      </p>
      {failed && (
        <p role="alert">
          {t(
            "Could not update this browser’s list. Check storage settings or keep the public link.",
          )}
        </p>
      )}
      <div className="button-row">
        <button type="button" className="button secondary" disabled={full} onClick={action}>
          {current ? t("Remove from this browser") : t("Save in this browser")}
        </button>
        {roles.length > 0 &&
          (onShow ? (
            <button type="button" className="text-link" onClick={onShow}>
              {t("View browser list")}
            </button>
          ) : (
            <Link
              className="text-link"
              href={"/jobs/" + browserListHash(fromPractice ? locale : undefined)}
              prefetch={false}
              target={fromPractice ? "_blank" : undefined}
              rel={fromPractice ? "noopener noreferrer" : undefined}
            >
              {t("View browser list")}
              {fromPractice && <span className="sr-only"> · {t("Opens separately")}</span>}
            </Link>
          ))}
        {!fromPractice && (
          <Link className="text-link" href={roleSignInHref(job.id)} prefetch={false}>
            {t("Sign in to save roles")}
          </Link>
        )}
      </div>
    </div>
  );
}
