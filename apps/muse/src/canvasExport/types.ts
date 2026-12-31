import type { FlowCanvasSnapshot } from "@splayflo/flow";

/** Where the export's files go: a picked folder, or one download each. */
export type ExportSink = {
  write: (name: string, blob: Blob) => Promise<void>;
};

/** The part of a File System Access folder handle the export writes with. */
export type ExportDirectory = {
  getFileHandle: (
    name: string,
    options: { create: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
};

export type CanvasExportMediaEntry = {
  assetId: string;
  file: string;
  type: string;
  size: number;
};

/**
 * Fields in write order for a `muse-canvas-export/1` manifest. Every new
 * export includes `chatHistories`. Import canvas treats an absent field in
 * a manifest from before chat nodes as `{}`.
 */
export type CanvasExportManifest = {
  format: string;
  exportedAt: string;
  origin: string;
  canvasId: string;
  name: string | null;
  snapshot: FlowCanvasSnapshot;
  llmHistories: Record<string, unknown>;
  textEditorHistories: Record<string, unknown>;
  chatHistories: Record<string, unknown>;
  media: CanvasExportMediaEntry[];
  missing: string[];
};

export type CanvasExportSummary = {
  name: string | null;
  nodes: number;
  histories: number;
  mediaFiles: number;
  bytes: number;
  missing: number;
};
