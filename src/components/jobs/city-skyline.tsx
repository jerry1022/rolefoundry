import type { JobCity } from "@/modules/jobs/city-guide";

export function CitySkyline({ city }: { city: JobCity }) {
  const tokyo = city === "tokyo";
  const accent = tokyo ? "#ffab8d" : "#66eadd";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 230"
      width="420"
      height="230"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="268" cy="129" r="96" fill={accent} opacity=".1" />
      <circle cx="268" cy="129" r="112" stroke={accent} strokeDasharray="1 6" opacity=".72" />
      <circle cx="268" cy="129" r="76" fill={accent} opacity=".92" />
      <path
        d="M50 195L138 152L166 162L213 138L258 163L289 150L330 169L387 125L420 142V230H50Z"
        fill="#285481"
      />
      <path
        d="M57 214H79V174H102V184H123V128H141V160H157V114H187V165H213V185H236V210H299V164H328V143H360V98H386V136H420V230H57Z"
        fill="#193556"
      />
      {tokyo ? (
        <g stroke="#152b4a" strokeWidth="4" strokeLinejoin="round">
          <path d="M231 200 Q260 155 266 59 H270 Q276 155 305 200 M247 164 H289 L255 137 H281 L261 110 H275 L264 89 H272" />
          <path
            d="M268 17V69 M257 110H279V116H257Z M263 64H273V70H263Z M244 167H292"
            fill={accent}
          />
          <path d="M242 192Q268 162 294 192 M259 124L278 148 M277 124L257 148" />
        </g>
      ) : (
        <g fill="#112a4b" stroke="#112a4b" strokeWidth="3">
          <path d="M268 13V60 M264 32H272V48H264Z M260 48H276V65H260Z M251 170H285L291 211H245Z" />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={`M252 ${61 + i * 14}h32l-4 12h-24Z`} />
          ))}
          <path
            d="M262 68V171"
            stroke={accent}
            opacity=".55"
            strokeWidth="2"
            strokeDasharray="7 7"
          />
        </g>
      )}
      <path
        d="M0 230L54 216H111V191H161V207H182V144H210V184H233V205H311V179H339V197H365V158H395V173H420V230Z"
        fill="#0e203c"
      />
      <path
        d="M131 144V165 M168 126V163 M178 126V163 M194 157V188 M317 187V205 M375 167V196 M385 167V196 M369 107V129 M379 107V129"
        stroke={accent}
        strokeWidth="3"
        strokeDasharray="4 6"
        opacity=".72"
      />
      <path
        d="M54 96H143 M107 87H168 M327 77H394 M348 85H406"
        stroke="#ebf9ff"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".52"
      />
    </svg>
  );
}
