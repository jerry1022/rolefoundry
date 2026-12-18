import { useState } from "react";
import { Check, Copy, Minus, X } from "lucide-react";
import type { sampleText } from "./sample-text";
import { sampleReview } from "@/modules/interview/sample-review";
import type { RagOutcome } from "@/modules/learning/rag-benchmark";
import styles from "./sample-review.module.css";

const { rows, stats } = sampleReview();

export function SampleReview({
  copy,
  url,
}: {
  copy: ReturnType<typeof sampleText>["review"];
  url: string;
}) {
  const [selection, select] = useState<number>();
  const [share, setShare] = useState<{ url: string; manual: boolean }>();
  const topics = [copy.camera, copy.audio, copy.desk, copy.proof, copy.closed, copy.lost];
  const selected = rows.find((row) => row.id === selection);
  const passage = (id: number | null) =>
    id === null ? copy.none : copy.cases[id - 1].reference?.passage;
  function outcome(status: RagOutcome) {
    const Icon = status === "abstained" ? Minus : status === "supported" ? Check : X;
    return (
      <span className={styles[status]}>
        <Icon aria-hidden="true" size={18} />
        <span>{copy[status]}</span>
      </span>
    );
  }
  async function shareLink() {
    try {
      await navigator.clipboard.writeText(url);
      setShare({ url, manual: false });
    } catch {
      setShare({ url, manual: true });
    }
  }
  return (
    <section
      className={"panel " + styles.panel}
      id="sample-review"
      aria-labelledby="review-question"
    >
      <h2 id="review-question">{copy.heading}</h2>
      <p>{copy.hint}</p>
      <div role="group" aria-labelledby="review-question" className={styles.runs}>
        <div className={styles.columns}>
          <span>{copy.subject}</span>
          <span>
            {copy.baseline}
            <b>
              {stats.baselinePassed}/{stats.paired}
            </b>
          </span>
          <span>
            {copy.reranked}
            <b>
              {stats.rerankedPassed}/{stats.paired}
            </b>
          </span>
        </div>
        {rows.map((row, i) => (
          <button
            key={row.id}
            className={styles.columns}
            type="button"
            aria-pressed={selection === row.id}
            aria-controls="sample-result"
            onClick={() => select(row.id)}
          >
            <span>
              {row.id} · {topics[i]}
            </span>
            <span>
              <span className="sr-only">{copy.baseline} </span>
              {outcome(row.baseline)}
            </span>
            <span>
              <span className="sr-only">{copy.reranked} </span>
              {outcome(row.reranked)}
            </span>
          </button>
        ))}
      </div>
      <div id="sample-result" aria-live="polite" aria-atomic="true">
        {selected && (
          <div className={styles.detail}>
            <h3>
              {selected.id} · {copy.cases[selected.id - 1].question}
            </h3>
            <dl>
              {(
                [
                  ["baseline", selected.before],
                  ["reranked", selected.after],
                ] as const
              ).map(([stage, id]) => (
                <div key={stage}>
                  <dt>{copy[stage]}</dt>
                  <dd>{passage(id)}</dd>
                </div>
              ))}
            </dl>
            <p>{copy[selected.change]}</p>
            {selected.change === "regressed" && (
              <>
                <h3>{copy.stronger}</h3>
                <blockquote>{copy.answer}</blockquote>
              </>
            )}
          </div>
        )}
      </div>
      <div className="interview-actions">
        <button type="button" className="button secondary" onClick={shareLink}>
          <Copy size={16} aria-hidden="true" />
          {copy.share}
        </button>
        {selected && (
          <button type="button" className="text-link" onClick={() => select(undefined)}>
            {copy.reset}
          </button>
        )}
      </div>
      {share?.url === url &&
        (share.manual ? (
          <label>
            {copy.manual}
            <input
              className="text-input"
              value={url}
              readOnly
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        ) : (
          <p role="status">{copy.copied}</p>
        ))}
    </section>
  );
}
