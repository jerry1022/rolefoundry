"use client";
import { Dashboard } from "../demo/dashboard";
import { CareerLanding } from "./landing";
import type { ReactNode } from "react";
export function CareerHome({
  children,
  highlights,
}: { children?: ReactNode; highlights?: ReactNode } = {}) {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
    <CareerLanding highlights={highlights}>{children}</CareerLanding>
  ) : (
    <Dashboard />
  );
}
