"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { msg, useI18n } from "@/lib/i18n";
import { ApplicationError } from "@/modules/platform/errors";
import { PageHeading } from "../ui/page-heading";
import type { ShareClient, PacketClient, ProjectClient } from "@/modules/outcomes/ports";
import type { ApplicationPacket } from "@/modules/outcomes/model";
import type { PortfolioProject } from "@/modules/outcomes/projects";
import type { EvidenceShare, ShareResult, PublicEvidence } from "@/modules/outcomes/sharing";
import { EvidenceView } from "./evidence-view";
import "./preparation.css";
type Props = { client: ShareClient; packets: PacketClient; projects: ProjectClient };
export function SharingScreen({ client, packets, projects }: Props) {
  const { t, fmt } = useI18n();
  const [records, setRecords] = useState<EvidenceShare[]>([]),
    [sources, setSources] = useState<ApplicationPacket[]>([]),
    [work, setWork] = useState<PortfolioProject[]>([]);
  const [packetId, setPacket] = useState(""),
    [publicName, setName] = useState(""),
    [factIds, setFacts] = useState<string[]>([]),
    [projectIds, setProjects] = useState<string[]>([]),
    [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState(false),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false);
  const [link, setLink] = useState<{ id: string; revision: number; url: string } | null>(null);
  const owner = useRef<string | null>(null),
    generation = useRef(0),
    live = useRef(true),
    locked = useRef(false),
    keys = useRef(new Map<string, string>());
  const clear = useCallback(() => {
    setRecords([]);
    setSources([]);
    setWork([]);
    setPacket("");
    setName("");
    setFacts([]);
    setProjects([]);
    setSelected(null);
    setPreview(false);
    setConsent(false);
    setLink(null);
    keys.current.clear();
  }, []);
  const fail = useCallback(
    (e: unknown) => {
      if (!live.current) return;
      if (e instanceof ApplicationError && [401, 403].includes(e.status)) {
        clear();
        owner.current = null;
      }
      setError(
        e instanceof ApplicationError
          ? e.message
          : msg("Preparation is unavailable. Your draft has not been submitted."),
      );
    },
    [clear],
  );
  const load = useCallback(async () => {
    if (locked.current) return;
    const stamp = ++generation.current;
    try {
      const page = await client.list();
      if (!live.current || stamp !== generation.current) return;
      if (owner.current && owner.current !== page.ownerId) clear();
      owner.current = page.ownerId;
      setRecords(page.data);
      setConsent(false);
      const source = await packets.list(),
        work = await projects.list();
      if (source.ownerId !== page.ownerId || work.ownerId !== page.ownerId) {
        clear();
        throw new ApplicationError(
          "RF_UNAUTHORIZED",
          401,
          msg("Your account changed. Refresh the private tracker."),
        );
      }
      if (live.current && stamp === generation.current) {
        setSources(source.data);
        setWork(work.data);
        setError("");
      }
    } catch (e) {
      if (stamp === generation.current) fail(e);
    }
  }, [client, packets, projects, clear, fail]);
  useEffect(() => {
    live.current = true;
    void load();
    const focus = () => void load();
    window.addEventListener("focus", focus);
    return () => {
      live.current = false;
      generation.current++;
      window.removeEventListener("focus", focus);
    };
  }, [load]);
  async function run(task: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      locked.current = false;
      if (live.current) setBusy(false);
    }
  }
  function accept(share: EvidenceShare) {
    if (share.ownerId !== owner.current) {
      clear();
      throw new ApplicationError(
        "RF_UNAUTHORIZED",
        401,
        msg("Your account changed. Refresh the private tracker."),
      );
    }
    setRecords((current) => [share, ...current.filter((s) => s.id !== share.id)]);
    setSelected(share.id);
    setConsent(false);
    setConfirmDelete(false);
  }
  function result(value: ShareResult) {
    accept(value.share);
    if (value.token)
      setLink({
        id: value.share.id,
        revision: value.share.revision,
        url: `${location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/proof/#${value.token}`,
      });
    else {
      setLink(null);
      setError(msg("This share already exists. Replace its link to receive a new URL."));
    }
  }
  const source = sources.find((p) => p.id === packetId),
    record = records.find((s) => s.id === selected);
  const candidates = (source?.resume?.content.facts ?? []).filter((f) => f.kind !== "contact"),
    workCandidates = work.filter((p) => p.packetId === packetId && p.evidenceUrl !== null);
  const draft: PublicEvidence | null =
    source && factIds.length + projectIds.length
      ? {
          publicName: publicName.trim(),
          title: source.input.title,
          company: source.input.company,
          facts: candidates
            .filter((f) => factIds.includes(f.id))
            .sort((a, b) => a.id.localeCompare(b.id))
            .map(({ text, kind, state }) => ({ text, kind, state })),
          projects: workCandidates
            .filter((p) => projectIds.includes(p.id))
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((p) => ({
              title: source.input.title,
              url: p.evidenceUrl!,
              completed: ["baseline", "evaluation", "readme"].every((id) =>
                p.completed.includes(id as PortfolioProject["completed"][number]),
              ),
            })),
        }
      : null;
  const value = record?.payload ?? draft;
  const rotationAvailable = record
    ? sources.some((p) => p.id === record.input.packetId) &&
      record.input.projectIds.every(
        (id) => work.find((p) => p.id === id)?.revision === record.input.projectRevisions[id],
      )
    : false;
  function changed() {
    setPreview(false);
    setConsent(false);
    setLink(null);
    setConfirmDelete(false);
  }
  return (
    <div className="preparation-workspace">
      <PageHeading
        eyebrow={t("Portfolio showcase")}
        title={t("Share selected evidence")}
        description={t(
          "Preview a role-specific snapshot, then explicitly publish only the evidence you choose.",
        )}
        action={
          <Link className="button secondary" href="/prepare/">
            {t("Application preparation")}
          </Link>
        }
      />
      <p className="notice">
        {t(
          "Private by default. Published links last seven days and can be revoked. Anyone with a link can view or copy its contents; revocation does not erase existing copies.",
        )}
      </p>
      {error && (
        <p role="alert" className="notice">
          {t(error)} {!owner.current && <Link href="/account/">{t("Account & privacy")}</Link>}
        </p>
      )}
      <div className="preparation-columns">
        <section className="panel">
          <h2>{t("Choose public evidence")}</h2>
          {record ? (
            <>
              <p>{t("You are reviewing a previously published snapshot.")}</p>
              <button
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setSelected(null);
                  changed();
                }}
              >
                {t("Create a new share")}
              </button>
            </>
          ) : (
            <>
              <label>
                {t("Saved preparation packets")}
                <select
                  aria-label={t("Saved preparation packets")}
                  value={packetId}
                  disabled={busy}
                  onChange={(e) => {
                    setPacket(e.target.value);
                    setFacts([]);
                    setProjects([]);
                    changed();
                  }}
                >
                  <option value="">{t("Choose a saved packet")}</option>
                  {sources.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.input.title} · {p.input.company}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("Public display name (optional)")}
                <input
                  value={publicName}
                  maxLength={100}
                  disabled={busy}
                  onChange={(e) => {
                    setName(e.target.value);
                    changed();
                  }}
                />
              </label>
              <fieldset disabled={busy}>
                <legend>{t("Select up to ten confirmed facts")}</legend>
                {candidates.map((f) => (
                  <label className="preparation-check" key={f.id}>
                    <input
                      type="checkbox"
                      checked={factIds.includes(f.id)}
                      disabled={!factIds.includes(f.id) && factIds.length >= 10}
                      onChange={(e) => {
                        setFacts((current) =>
                          e.target.checked
                            ? [...current, f.id]
                            : current.filter((id) => id !== f.id),
                        );
                        changed();
                      }}
                    />
                    <span>{f.text}</span>
                  </label>
                ))}
              </fieldset>
              <fieldset disabled={busy}>
                <legend>{t("Select up to three project references")}</legend>
                {workCandidates.map((p) => (
                  <label className="preparation-check" key={p.id}>
                    <input
                      type="checkbox"
                      checked={projectIds.includes(p.id)}
                      disabled={!projectIds.includes(p.id) && projectIds.length >= 3}
                      onChange={(e) => {
                        setProjects((current) =>
                          e.target.checked
                            ? [...current, p.id]
                            : current.filter((id) => id !== p.id),
                        );
                        changed();
                      }}
                    />
                    <span>
                      {p.requirement}
                      <small>{p.evidenceUrl}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <button
                className="button primary"
                disabled={busy || !draft}
                onClick={() => {
                  setPreview(true);
                  setConsent(false);
                }}
              >
                {t("Preview selected evidence")}
              </button>
            </>
          )}
        </section>
        <aside className="panel">
          <h2>{t("Your published shares")}</h2>
          <button className="button secondary" disabled={busy} onClick={() => void load()}>
            {t("Refresh")}
          </button>
          <ul className="preparation-saved">
            {records.map((s) => (
              <li key={s.id}>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => {
                    setSelected(s.id);
                    setPreview(true);
                    setConsent(false);
                    setLink(null);
                    setConfirmDelete(false);
                  }}
                >
                  {s.payload.title}
                  <span className="muted">
                    {s.revokedAt ? t("Revoked") : fmt.date(s.expiresAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      {preview && value && (
        <section className="panel preparation-result">
          <h2>{t("Public preview")}</h2>
          <h3>{value.publicName}</h3>
          <p>
            {value.title} · {value.company}
          </p>
          <p className="muted">
            {t(
              "Only the fields in this preview will be public. Private JD text, letters, notes and contact facts are excluded.",
            )}
          </p>
          <p>
            {t(
              "Owner-selected, self-reported evidence. This page does not certify skills or employment history.",
            )}
          </p>
          <EvidenceView value={value} />
          {record && (
            <p className="muted">
              {t("Published {date}; expires {expiry}.", {
                date: fmt.date(record.publishedAt),
                expiry: fmt.date(record.expiresAt),
              })}{" "}
              {record.revokedAt && t("Revoked")}
            </p>
          )}
          {record && sources.length > 0 && !rotationAvailable && (
            <p className="notice">
              {t("Source evidence changed. Create a new share and review the updated preview.")}
            </p>
          )}
          <label className="preparation-check">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(e) => setConsent(e.target.checked)}
            />
            {t(
              "I reviewed this preview and agree to publish these selected fields for seven days.",
            )}
          </label>
          <div className="button-row">
            {!record ? (
              <button
                className="button primary"
                disabled={busy || !consent || !draft}
                onClick={() =>
                  void run(async () => {
                    const input = {
                      packetId,
                      publicName: publicName.trim(),
                      factIds: [...factIds].sort(),
                      projectIds: [...projectIds].sort(),
                      projectRevisions: Object.fromEntries(
                        workCandidates
                          .filter((p) => projectIds.includes(p.id))
                          .map((p) => [p.id, p.revision]),
                      ),
                      publishConsent: true as const,
                    };
                    const encoded = JSON.stringify(input),
                      key = keys.current.get(encoded) ?? crypto.randomUUID();
                    keys.current.set(encoded, key);
                    result(await client.create(input, key));
                  })
                }
              >
                {t("Publish selected evidence")}
              </button>
            ) : (
              <>
                <button
                  className="button primary"
                  disabled={busy || !consent || !rotationAvailable}
                  onClick={() =>
                    void run(async () => {
                      result(await client.rotate(record.id, record.revision));
                    })
                  }
                >
                  {t("Replace with a new seven-day link")}
                </button>
                <button
                  className="button secondary"
                  disabled={busy || record.revokedAt !== null}
                  onClick={() =>
                    void run(async () => {
                      accept(await client.revoke(record.id, record.revision));
                      setLink(null);
                    })
                  }
                >
                  {t("Revoke link")}
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                >
                  {t("Delete share record")}
                </button>
              </>
            )}
          </div>
          {link &&
            record &&
            link.id === record.id &&
            link.revision === record.revision &&
            !record.revokedAt && (
              <div className="notice">
                <label>
                  {t("Copy this share URL now")}
                  <input
                    aria-label={t("Copy this share URL now")}
                    readOnly
                    value={link.url}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
                <p>
                  {t(
                    "The token is shown once. If you lose this URL, replace the link after reviewing the snapshot.",
                  )}
                </p>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  {t("Open public share")}
                </a>
              </div>
            )}
          {confirmDelete && record && (
            <div className="notice">
              <p>{t("Delete this share record and permanently disable its link?")}</p>
              <button
                className="button primary"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await client.remove(record.id, record.revision);
                    setRecords((current) => current.filter((s) => s.id !== record.id));
                    setSelected(null);
                    setPreview(false);
                    setLink(null);
                    setConfirmDelete(false);
                  })
                }
              >
                {t("Confirm deletion")}
              </button>
              <button className="button secondary" onClick={() => setConfirmDelete(false)}>
                {t("Cancel")}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
