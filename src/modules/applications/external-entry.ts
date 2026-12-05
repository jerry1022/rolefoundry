export const externalTrackerHref = "/applications/?add=external";
export const externalTrackerSignInHref = "/account/?returnExternalRole=1";

export function requestsExternalTracker(search: string) {
  const params = new URLSearchParams(search);
  const request = params.getAll("add");
  return request.length === 1 && request[0] === "external" && params.size === 1;
}
