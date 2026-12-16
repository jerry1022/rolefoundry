import { publicTrailIndex, trailIndexMetadata } from "@/modules/learning/public-course-trail";

export function generateMetadata() {
  return trailIndexMetadata("ja");
}

export default function Page() {
  return publicTrailIndex("ja");
}
