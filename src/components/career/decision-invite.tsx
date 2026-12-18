import { useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { decisionInvitation, type DecisionInviteProps } from "./decision-invitation";
import styles from "./role-practice.module.css";

export function DecisionInvite(props: DecisionInviteProps) {
  const { t } = props;
  const invitation = decisionInvitation(props);
  const preview = invitation.text + "\n\n" + invitation.url;
  const [open, setOpen] = useState(false);
  const [native, setNative] = useState(false);
  const [status, setStatus] = useState<"manual" | "copied" | "busy">();
  useEffect(() => setNative(typeof navigator.share === "function"), []);
  async function copy() {
    setStatus("busy");
    try {
      await navigator.clipboard.writeText(preview);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  async function share() {
    setStatus("busy");
    try {
      await navigator.share(invitation);
      setStatus(undefined);
    } catch (error) {
      setStatus(error instanceof Error && error.name === "AbortError" ? undefined : "manual");
    }
  }
  return (
    <details className={styles.report} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{t("Challenge a friend with this question")}</summary>
      <p>
        {t(
          "Only the scenario, both options and a link are included. Your answers and report stay private.",
        )}
      </p>
      {open && (
        <textarea
          aria-label={t("Challenge preview")}
          rows={7}
          readOnly
          value={preview}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div className={styles.reviewLinks}>
        {native && (
          <button
            className="text-link"
            type="button"
            disabled={status === "busy"}
            onClick={() => void share()}
          >
            <Share2 size={16} aria-hidden="true" /> {t("Share challenge")}
          </button>
        )}
        <button
          className="text-link"
          type="button"
          disabled={status === "busy"}
          onClick={() => void copy()}
        >
          <Copy size={16} aria-hidden="true" /> {t("Copy question and choices")}
        </button>
      </div>
      <div role="status">
        {status === "copied" && t("Question and choices copied.")}
        {status === "manual" && t("Select and copy the challenge preview above.")}
      </div>
    </details>
  );
}
