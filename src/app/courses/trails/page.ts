import { publicTrailIndex, trailIndexMetadata } from "@/modules/learning/public-course-trail";

export function generateMetadata() {
  return trailIndexMetadata("en");
}

export default function Page() {
  return publicTrailIndex("en");
}
