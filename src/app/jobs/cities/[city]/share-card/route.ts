import { ImageResponse } from "next/og";
import { createElement } from "react";
import { jobCities } from "@/modules/jobs/city-guide";
import { cityCopy } from "@/modules/jobs/city-copy";
import { CitySkyline } from "@/components/jobs/city-skyline";

export async function GET(_request: Request, { params }: { params: Promise<{ city: string }> }) {
  const { city: slug } = await params;
  const city = jobCities.find((c) => c === slug);
  if (!city || process.env.NEXT_PUBLIC_CATALOG_ENABLED !== "true")
    return new Response(null, { status: 404 });
  const labels = cityCopy(city, "en");
  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          display: "flex",
          width: 1200,
          height: 630,
          alignItems: "center",
          paddingLeft: 68,
          background: "#112543",
          color: "#f2f9ff",
        },
      },
      createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", width: 680 } },
        createElement(
          "div",
          { style: { color: "#81e5df", fontSize: 36 } },
          "RoleFoundry / City guides",
        ),
        createElement(
          "div",
          { style: { fontSize: 86, marginTop: 36, marginBottom: 40, fontWeight: 700 } },
          labels.title,
        ),
        createElement(
          "div",
          { style: { fontSize: 32, color: "#b9d6fb" } },
          "Openings · Required skills · Interview practice",
        ),
      ),
      createElement(
        "div",
        { style: { display: "flex", transform: "scale(1.42)" } },
        CitySkyline({ city }),
      ),
    ),
    { width: 1200, height: 630 },
  );
}
