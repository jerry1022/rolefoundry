import type { NextConfig } from "next";
import { documentRuntimeTrace } from "./scripts/document-runtime-trace.mjs";
const exporting = process.env.STATIC_EXPORT === "1";
const config: NextConfig = {
  // Live database pages, metadata and Route Handlers use .ts to stay out of the static demo.
  pageExtensions: exporting ? ["tsx"] : ["tsx", "ts"],
  env: {
    // Offer the hosted experience on this project's Pages build only.
    NEXT_PUBLIC_PROJECT_DEMO:
      exporting && process.env.GITHUB_REPOSITORY === "jerry1022/rolefoundry" ? "true" : "false",
    NEXT_PUBLIC_CATALOG_ENABLED:
      !exporting && process.env.ROLEFOUNDRY_CATALOG_ENABLED === "true" ? "true" : "false",
    NEXT_PUBLIC_IDENTITY_ENABLED:
      !exporting && process.env.ROLEFOUNDRY_IDENTITY_ENABLED === "true" ? "true" : "false",
  },
  // The dev server validates live routes that do not exist in the Pages export.
  // Keep checking the export's own generated routes and all project sources.
  typescript: { tsconfigPath: exporting ? "tsconfig.pages.json" : "tsconfig.json" },
  turbopack: { root: process.cwd() },
  devIndicators: false,
  outputFileTracingIncludes: exporting
    ? {}
    : { "/api/v1/admin/operations/*": documentRuntimeTrace() },
  ...(exporting ? { output: "export" } : { output: "standalone" }),
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  trailingSlash: true,
  images: { unoptimized: true },
};
export default config;
