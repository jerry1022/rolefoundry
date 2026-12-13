import { challenges } from "@/modules/learning/interview-challenges";
export {
  publicChallenge as default,
  challengeMetadata as generateMetadata,
} from "@/modules/learning/public-challenge";
export const dynamicParams = false;
export function generateStaticParams() {
  return challenges.map(({ slug }) => ({ slug }));
}
