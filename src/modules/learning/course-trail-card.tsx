import "server-only";
import { ImageResponse } from "next/og";
import { courseLessons } from "./course-lessons";
import type { PublishedCourseTrail } from "./course-trails";

/** Public editorial text only. No request values or visitor answers. */
export function courseTrailCard(trail: PublishedCourseTrail) {
  const minutes = courseLessons[trail.lesson].minutes;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundImage: "linear-gradient(125deg, #0b182d, #103846)",
        color: "#ffffff",
        padding: "56px 68px",
      }}
    >
      <div
        style={{ display: "flex", justifyContent: "space-between", fontSize: 28, fontWeight: 700 }}
      >
        <div>RoleFoundry</div>
        <div style={{ color: "#9efadd" }}>{`DEEPLEARNING.AI · ${minutes} MIN`}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 980 }}>
        <div style={{ fontSize: 28, color: "#9efadd", marginBottom: 16 }}>{trail.course}</div>
        <div style={{ fontSize: 62, fontWeight: 700, letterSpacing: "-1.5px", lineHeight: 1.12 }}>
          {trail.hook}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          borderTop: "1px solid #54848e",
          paddingTop: 26,
          fontSize: 28,
        }}
      >
        <div>Study the lesson. Practice the decision.</div>
        <div style={{ color: "#9efadd" }}>Open DeepLearning.AI</div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
