import "server-only";
import { ImageResponse } from "next/og";
import { skillLabels, type Skill } from "../skills/catalog";

// Fixed labels and artwork avoid stale counts, external resources and user-supplied text.
export function companyCard(skill?: Skill) {
  const label = skill ? skillLabels[skill] : "AI";
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        background: "linear-gradient(125deg, #071b32 15%, #123d6c 100%)",
        padding: "60px 72px",
        fontFamily: "sans-serif",
        color: "#f6faff",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontSize: 38, letterSpacing: -1, fontWeight: 700 }}>rolefoundry.</div>
        <div style={{ fontSize: 20, letterSpacing: 3, color: "#94deff" }}>
          AI CAREERS / SKILL GUIDE
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 740,
            fontWeight: 700,
            letterSpacing: -2,
            lineHeight: 1.08,
          }}
        >
          <div style={{ fontSize: label.length > 12 ? 68 : 87, color: "#89e7fa" }}>{label}</div>
          <div style={{ fontSize: 72 }}>Jobs by company</div>
        </div>
        <div
          style={{
            display: "flex",
            position: "relative",
            width: 280,
            height: 255,
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          {[85, 142, 202, 255].map((height, i) => (
            <div
              key={height}
              style={{
                display: "flex",
                flexDirection: "column",
                width: 60,
                height,
                background: ["#487ab3", "#71a8ec", "#7fcbfd", "#89e7fa"][i],
                borderRadius: "12px 12px 0 0",
                padding: "14px 12px",
              }}
            >
              {Array.from({ length: 2 + i * 2 }, (_, n) => (
                <div
                  key={n}
                  style={{ display: "flex", justifyContent: "space-between", marginBottom: 15 }}
                >
                  <div style={{ width: 12, height: 10, borderRadius: 2, background: "#164776" }} />
                  <div style={{ width: 12, height: 10, borderRadius: 2, background: "#164776" }} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 30,
          borderTop: "1px solid #507397",
          fontSize: 29,
        }}
      >
        <div>Explore openings and practice for interviews</div>
        <div style={{ color: "#89e7fa" }}>Study on DeepLearning.AI</div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
