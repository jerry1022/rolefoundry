import { publicSiteOrigin } from "@/modules/jobs/public-site";
import { createElement } from "react";
import { notFound } from "next/navigation";
import { PublicCourses } from "@/components/learning/public-courses";
export const metadata = {
  title: "Reviewed AI learning resources",
  description:
    "Explore reviewed learning resources by skill and difficulty. Check original providers, prerequisites and practical outcomes before choosing your next topic.",
  alternates: { canonical: publicSiteOrigin() + "/courses/" },
};
export default function CoursesPage() {
  if (process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true") notFound();
  return createElement(PublicCourses);
}
