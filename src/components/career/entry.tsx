"use client";
import { Dashboard } from "../demo/dashboard";
import { CareerLanding } from "./landing";
import type { PublicRolePreview } from "@/modules/jobs/preview";
export function CareerHome({
  roles,
  catalogError,
}: { roles?: PublicRolePreview[]; catalogError?: boolean } = {}) {
  return process.env.NEXT_PUBLIC_IDENTITY_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_CATALOG_ENABLED === "true" ? (
    <CareerLanding roles={roles} catalogError={catalogError} />
  ) : (
    <Dashboard />
  );
}
