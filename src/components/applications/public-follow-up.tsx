"use client";

import { useEffect, useRef, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { type BrowserRole, useBrowserRoles } from "../jobs/browser-roles";
import { GuardedLink, useNavigationCheck } from "../ui/navigation-guard";
import { RecruiterMessageDraft } from "./message-draft";
import styles from "./public-follow-up.module.css";

const stages = ["Saved", "Applied", "Interview"] as const;
type Stage = (typeof stages)[number];
function roleTarget(role?: BrowserRole): { title: string; company: string; stage: Stage } {
  const stage = role?.progress?.stage;
  return {
    title: role?.title ?? "",
    company: role?.company ?? "",
    stage: !role ? "Applied" : stage === "Interview" || stage === "Applied" ? stage : "Saved",
  };
}
export function PublicFollowUp() {
  const { t } = useI18n();
  const roles = useBrowserRoles().filter(
    ({ progress }) => progress?.stage !== "Offer" && progress?.stage !== "Closed",
  );
  const [target, setTarget] = useState(() => roleTarget());
  const [dirty, setDirty] = useState(false);
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current || !roles.length) return;
    initialized.current = true;
    const match = roles.find((role) => location.hash === "#role=" + role.id);
    if (match && (match.progress?.stage === "Applied" || match.progress?.stage === "Interview"))
      setTarget(roleTarget(match));
  }, [roles]);
  useNavigationCheck(
    () => !dirty || window.confirm(t("Discard your edits to this recruiter message?")),
  );
  useEffect(() => {
    if (!dirty) return;
    function leave(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);

  return (
    <div className={styles.page}>
      <header>
        <span className={styles.kicker}>
          <Mail aria-hidden="true" size={17} />
          {t("Write a follow-up email")}
        </span>
        <h1>{t("What should I write to the recruiter?")}</h1>
        <p>
          {t(
            "Ask about an application, confirm or reschedule an interview, or send a thank-you. Draft in English, Traditional Chinese or Japanese.",
          )}
        </p>
      </header>
      <div className={styles.layout}>
        <section className={"panel " + styles.editor} aria-label={t("Recruiter message draft")}>
          <RecruiterMessageDraft
            record={{
              ...target,
              title: target.title.trim(),
              company: target.company.trim(),
              workSampleUrl: null,
            }}
            busy={false}
            onDirtyChange={setDirty}
            targetFields={
              <>
                <legend>{t("Who are you writing to?")}</legend>
                {roles.length > 0 && (
                  <label>
                    {t("Use a role saved in this browser")}
                    <select
                      value=""
                      onChange={(e) => {
                        const role = roles.find((item) => item.id === e.target.value);
                        if (role) setTarget(roleTarget(role));
                      }}
                    >
                      <option value="" disabled>
                        {t("Choose a saved role")}
                      </option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.title} · {role.company}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className={styles.pair}>
                  <label>
                    {t("Role title")}
                    <input
                      maxLength={200}
                      autoComplete="off"
                      required
                      value={target.title}
                      onChange={(e) => setTarget({ ...target, title: e.target.value })}
                    />
                  </label>
                  <label>
                    {t("Company")}
                    <input
                      maxLength={200}
                      autoComplete="off"
                      required
                      value={target.company}
                      onChange={(e) => setTarget({ ...target, company: e.target.value })}
                    />
                  </label>
                </div>
                <label>
                  {t("Application stage")}
                  <select
                    value={target.stage}
                    onChange={(e) => setTarget({ ...target, stage: e.target.value as Stage })}
                  >
                    {stages.map((s) => (
                      <option key={s} value={s}>
                        {s === "Saved" ? t("Before applying") : t(s)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            }
          />
        </section>
        <aside className={styles.guide}>
          <h2>
            <ShieldCheck size={21} aria-hidden="true" />
            {t("Before you send")}
          </h2>
          <p>
            {t(
              "This draft stays on this page. Nothing is sent or saved automatically. Copy or download it before leaving.",
            )}
          </p>
          <ul>
            <li>
              {t(
                "Check the recruiter’s preferred contact method and any reply date they gave you.",
              )}
            </li>
            <li>
              {t("Add a specific detail from your conversation and replace the name placeholder.")}
            </li>
            <li>{t("For scheduling, include the date, time and time zone.")}</li>
          </ul>
          <GuardedLink href="/warmup/" prefetch={false} className="text-link">
            {t("Open interview warm-up")}
          </GuardedLink>
        </aside>
      </div>
    </div>
  );
}
