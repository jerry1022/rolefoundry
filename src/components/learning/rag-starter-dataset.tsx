"use client";

import { downloadFile } from "@/lib/download-file";
import { useI18n } from "@/lib/i18n";
import { ragStarterDataset } from "@/lib/rag-starter-dataset";

export function RagStarterDataset() {
  const { t, locale } = useI18n();
  const dataset = ragStarterDataset(locale, t);
  return (
    <details className="learning-rag-starter">
      <summary>{t("Try the RAG starter dataset")}</summary>
      <p className="muted">
        {t(
          "Use three fictional equipment-desk documents and six fixed questions. Index only the documents and keep the same questions before and after reranking.",
        )}
      </p>
      <button
        type="button"
        className="button secondary"
        onClick={() =>
          downloadFile(
            "rolefoundry-rag-starter.json",
            JSON.stringify(dataset, null, 2),
            "application/json;charset=utf-8",
          )
        }
      >
        {t("Download RAG starter dataset (JSON)")}
      </button>
      <details>
        <summary>{t("Preview documents and questions")}</summary>
        <dl>
          {dataset.documents.map(({ id, title, text }) => (
            <div key={id}>
              <dt>
                <strong>{title}</strong>
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <ol>
          {dataset.cases.map(({ id, question, reference }) => (
            <li key={id}>
              <p>{question}</p>
              <p className="muted">
                {reference
                  ? t("Expected source · {title}", {
                      title:
                        dataset.documents.find((document) => document.id === reference.documentId)
                          ?.title ?? reference.documentId,
                    })
                  : t("This question should go unanswered.")}
              </p>
            </li>
          ))}
        </ol>
      </details>
    </details>
  );
}
