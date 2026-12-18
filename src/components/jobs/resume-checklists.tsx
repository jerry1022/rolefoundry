"use client";

import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { browserListHash, useBrowserRoles } from "./browser-roles";

export function ResumeChecklists({ locale, label }: { locale: Locale; label: string }) {
  const roles = useBrowserRoles();
  if (!roles.some((row) => row.checklist)) return null;
  return (
    <Link className="text-link" prefetch={false} href={"/jobs/" + browserListHash(locale)}>
      {label}
    </Link>
  );
}
