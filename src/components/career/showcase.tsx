"use client";
import "./styles.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n, msg } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { createBrowserTransport } from "@/modules/platform/browser-http";
import { showcaseContent, showcaseSchema, type ShowcaseContent } from "@/modules/profile/showcase";
import { skillLabels, type Skill } from "@/modules/skills/catalog";
const request = createBrowserTransport();
const empty: ShowcaseContent = { title: "", bio: "", skills: [], projects: [] };
function Preview({ content }: { content: ShowcaseContent }) {
  const { t } = useI18n();
  return (
    <article className="panel showcase-preview">
      <p className="eyebrow">{t("Portfolio showcase")}</p>
      <h2>{content.title}</h2>
      <p className="interview-transcript">{content.bio}</p>
      <div className="career-links">
        {content.skills.map((s) => (
          <span className="badge" key={s}>
            {t(skillLabels[s])}
          </span>
        ))}
      </div>
      {content.projects.map((p, i) => (
        <section key={i}>
          <h3>{p.title}</h3>
          <p className="interview-transcript">{p.summary}</p>
          <a href={p.url} rel="noreferrer" target="_blank">
            {t("View project")}
          </a>
        </section>
      ))}
    </article>
  );
}
export function ShowcaseWorkspace() {
  const { t } = useI18n();
  const [content, setContent] = useState<ShowcaseContent>(empty),
    [storedContent, setStoredContent] = useState<ShowcaseContent>(empty),
    [revision, setRevision] = useState(0),
    [token, setToken] = useState<string | null>(null);
  const [publicView, setPublicView] = useState(false),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [preview, setPreview] = useState<string | null>(null),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view");
    if (view) {
      setPublicView(true);
      void request(`profile/showcase/public/${encodeURIComponent(view)}`)
        .then((r) => {
          setContent(showcaseContent.parse(r.data));
          setReady(true);
        })
        .catch(() => setError(msg("This showcase is unavailable or has been withdrawn.")))
        .finally(() => setBusy(false));
    } else if (process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true")
      void request("profile/showcase")
        .then((r) => {
          const s = showcaseSchema.parse(r.data);
          setContent(s.content ?? empty);
          setStoredContent(s.content ?? empty);
          setRevision(s.revision);
          setToken(s.token);
          setReady(true);
        })
        .catch(() => setError(msg("Sign in to manage your portfolio showcase.")))
        .finally(() => setBusy(false));
    else {
      setBusy(false);
      setError(msg("Sign in to manage your portfolio showcase."));
    }
  }, []);
  const encoded = JSON.stringify(content),
    valid = showcaseContent.safeParse(content).success;
  const save = async (publish: boolean, withdraw = false) => {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const s = showcaseSchema.parse(
        (
          await request("profile/showcase", {
            method: "POST",
            body: {
              expectedRevision: revision,
              content: showcaseContent.parse(withdraw ? storedContent : content),
              publish,
            },
          })
        ).data,
      );
      if (!withdraw) setContent(s.content!);
      setStoredContent(s.content!);
      setRevision(s.revision);
      setToken(s.token);
      setSaved(true);
    } catch {
      setError(
        msg(
          "The showcase could not be saved. Your edits are still here. Reload if another tab changed it.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  const shareUrl = token
    ? `${typeof window !== "undefined" ? window.location.origin : ""}${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/showcase/?view=${token}`
    : "";
  return (
    <>
      <PageHeading
        eyebrow={t("YOUR WORK, YOUR CHOICE")}
        title={t("Portfolio showcase")}
        description={t(
          "Choose what to share. Private answers, reports and evidence are never included automatically.",
        )}
      />
      {busy && <p role="status">{t("Loading…")}</p>}
      {error && (
        <p className="notice" role="alert">
          {t(error)}{" "}
          {!publicView && (
            <Link prefetch={false} href="/account/">
              {t("Account & privacy")}
            </Link>
          )}
        </p>
      )}
      {publicView
        ? ready && <Preview content={content} />
        : ready && (
            <>
              <section className="panel showcase-editor">
                <label>
                  {t("Showcase title")}
                  <input
                    disabled={busy}
                    maxLength={120}
                    value={content.title}
                    onChange={(e) => setContent({ ...content, title: e.target.value })}
                  />
                </label>
                <label>
                  {t("About your work")}
                  <textarea
                    disabled={busy}
                    rows={5}
                    maxLength={2000}
                    value={content.bio}
                    onChange={(e) => setContent({ ...content, bio: e.target.value })}
                  />
                </label>
                <fieldset>
                  <legend>{t("Skills to share")}</legend>
                  <div className="career-links">
                    {Object.entries(skillLabels).map(([id, label]) => (
                      <label key={id}>
                        <input
                          disabled={busy}
                          type="checkbox"
                          checked={content.skills.includes(id as Skill)}
                          onChange={(e) =>
                            setContent({
                              ...content,
                              skills: e.target.checked
                                ? [...content.skills, id as Skill]
                                : content.skills.filter((s) => s !== id),
                            })
                          }
                        />
                        {t(label)}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <h2>{t("Selected projects")}</h2>
                {content.projects.map((p, i) => (
                  <fieldset key={i}>
                    <legend>{t("Project {number}", { number: i + 1 })}</legend>
                    <label>
                      {t("Project title")}
                      <input
                        disabled={busy}
                        maxLength={160}
                        value={p.title}
                        onChange={(e) =>
                          setContent({
                            ...content,
                            projects: content.projects.map((v, n) =>
                              n === i ? { ...v, title: e.target.value } : v,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {t("Project summary")}
                      <textarea
                        disabled={busy}
                        maxLength={1000}
                        value={p.summary}
                        onChange={(e) =>
                          setContent({
                            ...content,
                            projects: content.projects.map((v, n) =>
                              n === i ? { ...v, summary: e.target.value } : v,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {t("Public project URL")}
                      <input
                        disabled={busy}
                        type="url"
                        value={p.url}
                        maxLength={2048}
                        onChange={(e) =>
                          setContent({
                            ...content,
                            projects: content.projects.map((v, n) =>
                              n === i ? { ...v, url: e.target.value } : v,
                            ),
                          })
                        }
                      />
                    </label>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() =>
                        setContent({
                          ...content,
                          projects: content.projects.filter((_, n) => n !== i),
                        })
                      }
                    >
                      {t("Remove project")}
                    </button>
                  </fieldset>
                ))}
                <button
                  className="button secondary"
                  disabled={busy || content.projects.length >= 12}
                  onClick={() =>
                    setContent({
                      ...content,
                      projects: [...content.projects, { title: "", summary: "", url: "" }],
                    })
                  }
                >
                  {t("Add project")}
                </button>
                {!valid && (
                  <p>
                    {t("Add a title and valid HTTPS project links before saving or previewing.")}
                  </p>
                )}
                <div className="career-links">
                  <button
                    className="button secondary"
                    disabled={!valid || busy}
                    onClick={() => setPreview(encoded)}
                  >
                    {t("Preview selected content")}
                  </button>
                  <button
                    className="button secondary"
                    disabled={!valid || busy}
                    onClick={() => void save(false)}
                  >
                    {t("Save privately and withdraw public page")}
                  </button>
                  <button
                    className="button primary"
                    disabled={!valid || busy || preview !== encoded}
                    onClick={() => void save(true)}
                  >
                    {t("Publish this preview")}
                  </button>
                </div>
                <p>
                  {t(
                    "Publishing makes this selected content accessible to anyone with the link. Withdrawing invalidates the previous link.",
                  )}
                </p>
                {saved && <p role="status">{t("Saved")}</p>}
                {shareUrl && (
                  <>
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() => void save(false, true)}
                    >
                      {t("Withdraw published showcase")}
                    </button>
                    <p>
                      <a href={shareUrl}>{t("Open published showcase")}</a>
                      <br />
                      <code className="showcase-url">{shareUrl}</code>
                    </p>
                  </>
                )}
              </section>
              {preview === encoded && valid && <Preview content={showcaseContent.parse(content)} />}
            </>
          )}
    </>
  );
}
