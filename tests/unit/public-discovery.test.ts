import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { learningActivity, publicToolMetadata, siteIdentity } from "../../src/lib/public-discovery";
afterEach(() => vi.unstubAllEnvs());

it.each(["prepare", "warmup", "radar"] as const)(
  "declares one canonical %s address and omits it for the static demo",
  (tool) => {
    vi.stubEnv("ROLEFOUNDRY_PUBLIC_ORIGIN", "https://jobs.example");
    vi.stubEnv("STATIC_EXPORT", "0");
    vi.stubEnv("VERCEL_ENV", "preview");
    const page = publicToolMetadata(tool);
    const url = "https://jobs.example/" + tool + "/";
    expect(page.alternates?.canonical).toBe(url);
    expect(page.openGraph?.url).toBe(url);
    expect(page.description).toBeTruthy();
    expect(page.robots).toMatchObject({ index: false });
    vi.stubEnv("STATIC_EXPORT", "1");
    expect(publicToolMetadata(tool).alternates).toBeUndefined();
  },
);

it("safely renders a localized original activity separate from its suggested course", () => {
  vi.stubEnv("ROLEFOUNDRY_PUBLIC_ORIGIN", "https://jobs.example");
  const name = "課題 </script><script>marker</script>";
  const url = "https://jobs.example/courses/portfolio-labs/ja/";
  const html = renderToStaticMarkup(
    learningActivity(
      {
        title: name,
        description: "Read a sample",
        alternates: { canonical: url },
        openGraph: { images: [{ url: "https://jobs.example/poster.jpg" }] },
      },
      "ja",
      "Portfolio exercise",
    ),
  );
  expect(html.split("</script>")).toHaveLength(2);
  expect(html).not.toContain("<script>marker");
  const data = JSON.parse(html.slice(html.indexOf(">") + 1, html.lastIndexOf("</script>")));
  expect(data).toMatchObject({
    "@type": "LearningResource",
    name,
    url,
    inLanguage: "ja",
    isPartOf: { name: "RoleFoundry", url: "https://jobs.example/" },
  });
  expect(data).not.toHaveProperty("provider");
  expect(renderToStaticMarkup(siteIdentity())).toContain('"@type":"WebSite"');
});
