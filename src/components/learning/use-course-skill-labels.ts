"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { localizedSkillName, type SkillDictionary } from "@/modules/skills/model";
import type { SkillClient } from "@/modules/skills/ports";

/** Reuse only the exact dictionary requested by this catalog, including in-flight reads. */
export function useCourseSkillLabels(
  client: SkillClient,
  version: number | undefined,
  locale: string,
) {
  const pending = useRef<{
    client: SkillClient;
    version: number;
    request: Promise<SkillDictionary>;
  } | null>(null);
  const [snapshot, setSnapshot] = useState<SkillDictionary>();
  const [failed, setFailed] = useState<number>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (version === undefined) return;
    let active = true;
    if (pending.current?.client !== client || pending.current.version !== version) {
      pending.current = { client, version, request: client.get(version) };
    }
    const current = pending.current;
    void current.request
      .then((data) => {
        if (data.version !== version) throw new Error("Unexpected skill dictionary version");
        if (active) {
          setSnapshot(data);
          setFailed(undefined);
        }
      })
      .catch(() => {
        if (pending.current === current) pending.current = null;
        if (active) setFailed(version);
      });
    return () => {
      active = false;
    };
  }, [client, version, attempt]);

  const labels = useMemo<Record<string, string>>(() => {
    if (!snapshot || (version !== undefined && snapshot.version !== version)) return {};
    return Object.fromEntries(
      snapshot.skills
        .filter((skill) => skill.status === "active")
        .map((skill) => [skill.id, localizedSkillName(skill, locale)]),
    );
  }, [snapshot, version, locale]);

  return {
    labels,
    retry:
      version !== undefined && failed === version
        ? () => {
            setFailed(undefined);
            setAttempt((n) => n + 1);
          }
        : undefined,
  };
}
