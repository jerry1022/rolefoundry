import { careerPathIds, type CareerPathId } from "./specializations";

// Only a public career preset crosses the sign-in boundary.
export function careerInterviewPath(
  params: Pick<URLSearchParams, "get" | "size">,
  key: "path" | "returnInterviewPath" = "path",
) {
  if (params.size !== 1) return undefined;
  const value = params.get(key);
  return careerPathIds.find((id) => id === value);
}

export function careerInterviewHref(path: CareerPathId) {
  return `/interviews/?path=${path}`;
}
