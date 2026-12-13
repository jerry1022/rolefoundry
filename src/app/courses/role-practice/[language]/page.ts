export {
  rolePracticePage as default,
  rolePracticeMetadata as generateMetadata,
} from "@/modules/learning/public-role-finder";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ language: "zh-tw" }, { language: "ja" }];
}
