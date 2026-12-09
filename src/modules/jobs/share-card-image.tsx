import "server-only";
import { ImageResponse } from "next/og";
import { roleShareCardContent, roleShareCardSize } from "./share-card";
import type { PublishedJob } from "./model";

export function renderRoleShareCard(job: PublishedJob) {
  const { title, company, facts, label } = roleShareCardContent(job);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "linear-gradient(136deg, #102e28 7%, #214b40 100%)",
        color: "#f7f8f5",
        padding: "54px 74px 48px",
        justifyContent: "space-between",
        borderLeft: "12px solid #d8ecb1",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", color: "#d8ecb1", fontSize: 32, fontWeight: 700 }}>
          rolefoundry.
        </div>
        <div
          style={{
            display: "flex",
            color: "#d8ecb1",
            fontSize: 16,
            fontWeight: 700,
            letterSpacing: 2,
            border: "1px solid #718b6e",
            borderRadius: 24,
            padding: "9px 16px",
          }}
        >
          {label}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div
          style={{
            fontSize: title.length > 82 ? 48 : title.length > 54 ? 55 : 67,
            fontWeight: 700,
            lineHeight: 1.12,
            letterSpacing: -1.6,
            overflowWrap: "break-word",
          }}
        >
          {title}
        </div>
        {company && (
          <div style={{ color: "#c5dad0", fontSize: 27, overflowWrap: "break-word" }}>
            {company}
          </div>
        )}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderTop: "1px solid #718b6e",
          paddingTop: 20,
          fontSize: 20,
        }}
      >
        <div style={{ display: "flex", color: "#c5dad0", maxWidth: 596 }}>{facts}</div>
        <div style={{ display: "flex", color: "#d8ecb1", textAlign: "right" }}>
          View requirements and interview practice
        </div>
      </div>
    </div>,
    {
      ...roleShareCardSize,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
