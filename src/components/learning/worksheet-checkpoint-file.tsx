"use client";

import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

export function WorksheetCheckpointFile<T>({
  onRead,
  parse,
  maxBytes,
}: {
  onRead: (checkpoint: T | null) => void;
  parse: (bytes: Uint8Array) => T;
  maxBytes: number;
}) {
  const { t } = useI18n();
  const [status, setStatus] = useState<"idle" | "reading" | "error">("idle");
  const request = useRef(0);

  async function read(file?: File) {
    const stamp = ++request.current;
    onRead(null);
    setStatus(file ? "reading" : "idle");
    if (!file) return;
    try {
      if (file.size > maxBytes) throw new Error("Invalid worksheet checkpoint.");
      const checkpoint = parse(new Uint8Array(await file.arrayBuffer()));
      if (stamp !== request.current) return;
      onRead(checkpoint);
      setStatus("idle");
    } catch {
      if (stamp === request.current) setStatus("error");
    }
  }

  return (
    <>
      <label>
        {t("Worksheet checkpoint file")}
        <input
          type="file"
          accept=".json,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void read(file);
          }}
        />
      </label>
      {status === "reading" && <p role="status">{t("Reading the worksheet checkpoint…")}</p>}
      {status === "error" && (
        <p role="alert">{t("Choose a valid RoleFoundry worksheet checkpoint of 8 KB or less.")}</p>
      )}
    </>
  );
}
