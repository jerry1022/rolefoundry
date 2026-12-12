"use client";

import { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { localizedJobText, type PublishedJob } from "@/modules/jobs/model";
import { roleSignInHref } from "@/modules/jobs/role-signin";
import { maxComparedRoles } from "@/modules/jobs/comparison";
import { searchSkills } from "@/modules/jobs/search-skills";
import type { CatalogClient } from "@/modules/jobs/ports";
import {
  useBrowserRoles,
  browserRoleLimit,
  browserRolesAnchor,
  keepBrowserRole,
  forgetBrowserRole,
  clearBrowserRoles,
} from "./browser-roles";
import styles from "./browser-role-list.module.css";

export function BrowserSaveOffer({ job, onShow }: { job: PublishedJob; onShow?: () => void }) {
  const { t } = useI18n();
  const roles = useBrowserRoles();
  const current = roles.find((row) => row.id === job.id);
  const [failed, setFailed] = useState(false);
  const full = !current && roles.length >= browserRoleLimit;
  const action = () => {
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
            <Link className="text-link" href={"/jobs/#" + browserRolesAnchor} prefetch={false}>
              {t("View browser list")}
            </Link>
          ))}
        <Link className="text-link" href={roleSignInHref(job.id)} prefetch={false}>
          {t("Sign in to save roles")}
        </Link>
      </div>
    </div>
  );
}

export function BrowserRoleList({
  catalog,
  comparisonIds,
  onCompare,
}: {
  catalog: Pick<CatalogClient, "list">;
  comparisonIds: readonly string[];
  onCompare: (id: string, title: string) => void;
}) {
  const { t, locale } = useI18n();
  const roles = useBrowserRoles();
  const [failed, setFailed] = useState(false);
  const [sample, setSample] = useState<PublishedJob[]>();
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(false);

  async function check() {
    setRetry(false);
    setLoading(true);
    setSample(undefined);
    try {
      const result = await catalog.list({ q: "", limit: 50 }, AbortSignal.timeout(10000));
      setSample(searchSkills(result.data, Date.now()).eligible);
    } catch {
      setRetry(true);
    } finally {
      setLoading(false);
    }
  }
  if (!roles.length) return null;
  return (
    <section
      id={browserRolesAnchor}
      className={styles.list}
      tabIndex={-1}
      aria-label={t("Roles saved in this browser")}
    >
      <h2>
        {t("Roles saved in this browser")} · {roles.length}/{browserRoleLimit}
      </h2>
      <p>
        {t(
          "Anyone using this browser can see these saved roles. They stay separate from your account.",
        )}
      </p>
      <p className="muted">
        {t(
          "Check up to 50 recent public openings to compare roles. An older link may still work even if it is missing here.",
        )}
      </p>
      <div className="button-row">
        <button type="button" className="button secondary" disabled={loading} onClick={check}>
          {loading
            ? t("Loading public requirements…")
            : retry
              ? t("Job list unavailable. Retry search")
              : t("Check for roles to compare")}
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => {
            if (
              window.confirm(
                t(
                  "Clear the browser list? Account bookmarks and your separate comparison will stay in place.",
                ),
              )
            )
              setFailed(!clearBrowserRoles());
          }}
        >
          {t("Clear browser list")}
        </button>
      </div>
      {failed && (
        <p role="alert">
          {t(
            "Could not update this browser’s list. Check storage settings or keep the public link.",
          )}
        </p>
      )}
      {sample && (
        <p role="status">
          {t("Found in the current sample · {n} of {total}", {
            n: roles.filter((row) => sample.some((job) => job.id === row.id)).length,
            total: roles.length,
          })}
        </p>
      )}
      <ul>
        {roles.map((row) => {
          const job = sample?.find((candidate) => candidate.id === row.id);
          const selected = comparisonIds.includes(row.id);
          const title = job ? localizedJobText(job, locale).title : row.title;
          return (
            <li key={row.id} className="panel">
              <small>{job?.company ?? row.company}</small>
              <h3>
                <Link className="text-link" prefetch={false} href={"/roles/" + row.id + "/"}>
                  {title}
                </Link>
              </h3>
              {sample && !job && (
                <p className="muted">
                  {t("Outside this sample. Open the role to check its status.")}
                </p>
              )}
              {job && row.versionId !== job.versionId && (
                <p>{t("Updated since you saved it. Review the current requirements.")}</p>
              )}
              {job && (
                <label className="catalog-compare-toggle">
                  <input
                    type="checkbox"
                    disabled={!selected && comparisonIds.length >= maxComparedRoles}
                    checked={selected}
                    aria-label={t("Compare {title}", { title })}
                    onChange={() => onCompare(job.id, job.title)}
                  />
                  {t("Add to comparison")}
                </label>
              )}
              <button
                className="text-link"
                type="button"
                onClick={() => setFailed(!forgetBrowserRole(row.id))}
              >
                {t("Remove from this browser")}
                <span className="sr-only"> · {title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
