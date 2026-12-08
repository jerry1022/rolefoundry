"use client";

import {
  parseRagWorksheetCheckpoint,
  ragCheckpointMaxBytes,
  type RagWorksheetCheckpoint,
} from "@/modules/learning/rag-benchmark";

import { WorksheetCheckpointFile } from "./worksheet-checkpoint-file";

export function RagCheckpointFile({
  onRead,
}: {
  onRead: (checkpoint: RagWorksheetCheckpoint | null) => void;
}) {
  return (
    <WorksheetCheckpointFile
      onRead={onRead}
      parse={parseRagWorksheetCheckpoint}
      maxBytes={ragCheckpointMaxBytes}
    />
  );
}
