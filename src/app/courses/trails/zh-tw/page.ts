import { publicTrailIndex, trailIndexMetadata } from "@/modules/learning/public-course-trail";

export function generateMetadata() {
  return trailIndexMetadata("zh-TW");
}

export default function Page() {
  return publicTrailIndex("zh-TW");
}
