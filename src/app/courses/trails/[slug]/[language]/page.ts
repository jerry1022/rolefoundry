import { courseTrails } from "@/modules/learning/course-trails";

export {
  publicTrail as default,
  trailMetadata as generateMetadata,
} from "@/modules/learning/public-course-trail";

export const dynamicParams = false;

export function generateStaticParams() {
  return courseTrails.flatMap(({ slug }) =>
    ["zh-tw", "ja"].map((language) => ({ slug, language })),
  );
}
