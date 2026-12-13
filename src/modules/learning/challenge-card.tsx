import "server-only";
import { ImageResponse } from "next/og";
import type { InterviewChallenge } from "./interview-challenges";

// Use only public editorial text. No request values, network resources or user answers.
export function challengeCard(item: InterviewChallenge) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backgroundImage: "linear-gradient(120deg, #0b182d, #103846)",
        color: "#ffffff",
        padding: "58px 68px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: 33,
          fontWeight: 700,
        }}
      >
        <div>RoleFoundry</div>
        <div style={{ color: "#9efadd", fontSize: 25 }}>01 MIN / AI INTERVIEW</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 795 }}>
          <div style={{ fontSize: 30, color: "#9efadd", marginBottom: 18 }}>{item.topic}</div>
          <div style={{ fontSize: 68, fontWeight: 700, letterSpacing: "-2px", lineHeight: 1.13 }}>
            {item.headline}
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            width: 210,
            height: 210,
            border: "3px solid #448484",
            borderRadius: 105,
            justifyContent: "center",
            color: "#9efadd",
            background: "#0e2234",
          }}
        >
          <div style={{ fontSize: 94, fontWeight: 700, lineHeight: 1 }}>60</div>
          <div style={{ fontSize: 23 }}>SECONDS</div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid #54848e",
          paddingTop: 28,
          fontSize: 27,
        }}
      >
        <div>Pick an answer. Get instant feedback.</div>
        <div style={{ color: "#9efadd" }}>Explore a DeepLearning.AI lesson</div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
