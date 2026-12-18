"use client";
import { useState } from "react";
import { Copy, UsersRound } from "lucide-react";
import {
  invitationLabels,
  studyInvitation,
  type StudyInviteInput,
} from "@/modules/learning/study-invite";
import styles from "./course-guide.module.css";

export function StudyInvite(props: StudyInviteInput) {
  const text = studyInvitation(props);
  const labels = invitationLabels[props.locale];
  const [notice, setNotice] = useState<{ text: string; copied: boolean }>();
  if (!text) return null;

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice({ text: value, copied: true });
    } catch {
      setNotice({ text: value, copied: false });
    }
  }

  return (
    <details className={styles.invite}>
      <summary>
        <UsersRound size={18} aria-hidden="true" />
        {labels.heading}
      </summary>
      <p>{labels.privacy}</p>
      <textarea
        aria-label={labels.preview}
        readOnly
        rows={10}
        value={text}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className={styles.actions}>
        <button type="button" className="button secondary" onClick={() => copy(text)}>
          <Copy size={16} aria-hidden="true" />
          {labels.copy}
        </button>
        <span role="status">
          {notice?.text === text && (notice.copied ? labels.copied : labels.manual)}
        </span>
      </div>
    </details>
  );
}
