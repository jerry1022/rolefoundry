/** Deployment-controlled origin only: request Host headers and private query strings never enter share URLs. */
export function publicSiteOrigin() {
  const value = process.env.ROLEFOUNDRY_PUBLIC_ORIGIN || "https://rolefoundry.vercel.app";
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("The public site origin is invalid.");
  return url.origin;
}
