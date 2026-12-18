"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n, msg } from "@/lib/i18n";
import { PageHeading } from "../ui/page-heading";
import { ApplicationError } from "@/modules/platform/errors";
import { accessRequestInput, accessRequestPolicy } from "@/modules/identity/access-requests";
import { createAccessRequestClient } from "@/modules/identity/adapters/access-requests-client";
import { WorkspacePreview } from "./workspace-preview";
import "./access-requests.css";
const client = createAccessRequestClient(),
  enabled = process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true";
export function AccessRequestForm() {
  const { t, locale } = useI18n(),
    id = useId();
  const [email, setEmail] = useState(""),
    [permission, setPermission] = useState(false),
    [busy, setBusy] = useState(false),
    [received, setReceived] = useState(false),
    [error, setError] = useState("");
  const mounted = useRef(false),
    locked = useRef(false),
    pending = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      pending.current?.abort();
    };
  }, []);
  return (
    <div
      className={enabled ? "access-request-page access-request-connected" : "access-request-page"}
    >
      <PageHeading
        eyebrow={t("Your private workspace")}
        title={t("Request workspace access")}
        description={t(
          "An administrator reviews requests before offering an invitation. You can browse roles and practice while you wait.",
        )}
      />
      {enabled ? (
        <div className="access-request-layout">
          <div>
            <a href="#workspace-preview" className="text-link access-preview-jump">
              {t("See what you can try without signing in")}
            </a>
            <p className="muted" id={`${id}-notice`}>
              {t(
                "We use your email to review this request and send an invitation if approved. Contact details are scheduled for deletion after 14 days.",
              )}
            </p>
            {received && (
              <p className="notice" role="status">
                {t("Request received. If approved, use the invitation email to sign in.")}
              </p>
            )}
            {error && (
              <p className="notice" role="alert">
                {t(error)}
              </p>
            )}
            <form
              className="panel access-request-form"
              onSubmit={async (event) => {
                event.preventDefault();
                if (locked.current) return;
                const parsed = accessRequestInput.safeParse({
                  email,
                  locale,
                  policyVersion: accessRequestPolicy,
                  contactPermission: permission,
                });
                if (!parsed.success) {
                  setError(msg("Enter a valid email and agree to contact about this request."));
                  return;
                }
                locked.current = true;
                setBusy(true);
                setError("");
                setReceived(false);
                const controller = new AbortController();
                pending.current = controller;
                try {
                  await client.submit(parsed.data, controller.signal);
                  if (mounted.current) {
                    setReceived(true);
                    setEmail("");
                    setPermission(false);
                  }
                } catch (problem) {
                  if (mounted.current && !controller.signal.aborted)
                    setError(
                      problem instanceof ApplicationError
                        ? problem.message
                        : msg("Your access request could not be submitted. Please try again."),
                    );
                } finally {
                  locked.current = false;
                  if (mounted.current) setBusy(false);
                  if (pending.current === controller) pending.current = null;
                }
              }}
            >
              <label htmlFor={`${id}-email`}>{t("Email address")}</label>
              <input
                id={`${id}-email`}
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                aria-describedby={`${id}-notice`}
                disabled={busy}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <label className="access-request-permission">
                <input
                  type="checkbox"
                  autoComplete="off"
                  required
                  disabled={busy}
                  checked={permission}
                  onChange={(event) => setPermission(event.target.checked)}
                />
                <span>{t("I want to be contacted about this workspace access request.")}</span>
              </label>
              <button className="button primary" disabled={busy}>
                {busy ? t("Submitting request…") : t("Submit access request")}
              </button>
            </form>
            <p>
              {t("Already have an invitation?")}{" "}
              <Link prefetch={false} href="/account/">
                {t("Sign in with an invitation.")}
              </Link>
            </p>
          </div>
          <WorkspacePreview />
        </div>
      ) : (
        <p className="notice">
          {t(
            "Workspace access requests are available on the connected site. You can still prepare and practice here.",
          )}
        </p>
      )}
      <div className="button-row">
        <Link prefetch={false} className="button secondary" href="/prepare/">
          {t("Application preparation")}
        </Link>
        <Link prefetch={false} className="button secondary" href="/warmup/">
          {t("Interview warm-up")}
        </Link>
      </div>
    </div>
  );
}
