import type { MetadataRoute } from "next";
import { publicSiteOrigin } from "@/modules/jobs/public-site";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/account/",
        "/applications/",
        "/workspace/",
        "/outcomes/",
        "/matches/",
        "/resume/",
        "/projects/",
        "/share/",
        "/proof/",
        "/feedback/",
      ],
    },
    sitemap: `${publicSiteOrigin()}/sitemap.xml`,
  };
}
