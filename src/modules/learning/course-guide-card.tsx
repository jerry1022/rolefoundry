import "server-only";
import { ImageResponse } from "next/og";
import type { LearningCourse } from "./model";

export function courseGuideCard(course: LearningCourse) {
  const title = course.title.length > 115 ? course.title.slice(0, 112) + "..." : course.title;
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "60px 74px",
        background: "linear-gradient(126deg,#091c3b 12%,#104263 98%)",
        fontFamily: "sans-serif",
        color: "#f7fcff",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>rolefoundry.</div>
        <div style={{ fontSize: 24, letterSpacing: 4, color: "#8beed9" }}>COURSE TO CAREER</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 30, color: "#9fd6ff", marginBottom: 16 }}>DeepLearning.AI</div>
        <div
          style={{
            fontSize: title.length > 70 ? 55 : title.length > 38 ? 68 : 80,
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: -2,
          }}
        >
          {title}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          borderTop: "1px solid #5793b8",
          paddingTop: 30,
          fontSize: 29,
          justifyContent: "space-between",
        }}
      >
        <div>Related jobs</div>
        <div style={{ color: "#8beed9" }}>
          {course.practice.minutes + " min portfolio exercise"}
        </div>
        <div>Interview practice</div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" },
    },
  );
}
