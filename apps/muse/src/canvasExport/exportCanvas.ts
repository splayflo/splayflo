import {
  type CanvasForExport,
  collectMediaReferences,
  type FlowStorage,
} from "@splayflo/flow";
import { canvasExportFileName } from "./canvasExportFileName";
import { CANVAS_EXPORT_FORMAT, CANVAS_EXPORT_MANIFEST_FILE } from "./constants";
import type {
  CanvasExportManifest,
  CanvasExportMediaEntry,
  CanvasExportSummary,
  ExportSink,
} from "./types";
import { withoutDrafts } from "./withoutDrafts";

type ExportCanvasInput = {
  canvasId: string;
  storage: {
    canvases: Pick<FlowStorage["canvases"], "list" | "readForExport">;
    media: Pick<FlowStorage["media"], "get">;
  };
  /** Makes the pending canvas saves and says if one failed (`storage.idle`). */
  idle: () => Promise<{ failed: boolean }>;
  /**
   * Asks where the files go. Called before anything else, while the click's
   * user activation still lets it open a folder picker; null when the person
   * cancels.
   */
  openSink: () => Promise<ExportSink | null>;
  origin: string;
  now: () => Date;
};

/**
 * Read the snapshot and histories from `storage.canvases.readForExport`.
 * Remove drafts from the exported snapshot and gather the media references
 * from it and the histories. Write `manifest.json` and the available files.
 * List unavailable asset IDs under `missing`. The stored canvas is unchanged.
 * Return null if the user cancels the picker. If the last change is unsaved
 * or the stored canvas is unavailable, throw before writing any files.
 */
export async function exportCanvas({
  canvasId,
  storage,
  idle,
  openSink,
  origin,
  now,
}: ExportCanvasInput): Promise<CanvasExportSummary | null> {
  const sink = await openSink();
  if (sink === null) {
    return null;
  }
  if ((await idle()).failed) {
    throw new Error("The canvas's last change is not saved yet");
  }
  const read = await storage.canvases.readForExport(canvasId);
  let canvas: CanvasForExport;
  switch (read.kind) {
    case "absent":
      throw new Error("The canvas has not been saved yet");
    case "unreadable":
      throw new Error(read.reason);
    case "present":
      canvas = read.value;
      break;
    default: {
      const _exhaustive: never = read;
      throw new Error(`Unhandled export read: ${JSON.stringify(_exhaustive)}`);
    }
  }
  const { histories } = canvas;
  const snapshot = withoutDrafts(canvas.snapshot);
  const listed = await storage.canvases.list();
  let name: string | null;
  switch (listed.kind) {
    case "present":
      name = listed.value.find((entry) => entry.id === canvasId)?.name ?? null;
      break;
    // The name is only a label: a list that cannot be read or has not
    // arrived leaves it out.
    case "absent":
    case "unreadable":
    case "unknown":
      name = null;
      break;
    default: {
      const _exhaustive: never = listed;
      throw new Error(`Unhandled list answer: ${JSON.stringify(_exhaustive)}`);
    }
  }

  const files: { entry: CanvasExportMediaEntry; blob: Blob }[] = [];
  const missing: string[] = [];
  for (const assetId of collectMediaReferences([
    snapshot,
    histories.llm,
    histories.textEditor,
    histories.chat,
  ])) {
    const blob = await storage.media.get(assetId);
    if (blob === undefined) {
      missing.push(assetId);
    } else {
      files.push({
        entry: {
          assetId,
          file: canvasExportFileName(assetId, blob.type),
          type: blob.type,
          size: blob.size,
        },
        blob,
      });
    }
  }

  const manifest: CanvasExportManifest = {
    format: CANVAS_EXPORT_FORMAT,
    exportedAt: now().toISOString(),
    origin,
    canvasId,
    name,
    snapshot,
    llmHistories: histories.llm,
    textEditorHistories: histories.textEditor,
    chatHistories: histories.chat,
    media: files.map(({ entry }) => entry),
    missing,
  };
  await sink.write(
    CANVAS_EXPORT_MANIFEST_FILE,
    new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" })
  );
  for (const { entry, blob } of files) {
    await sink.write(entry.file, blob);
  }

  return {
    name,
    nodes: snapshot.nodes.length,
    histories:
      Object.keys(histories.llm).length +
      Object.keys(histories.textEditor).length +
      Object.keys(histories.chat).length,
    mediaFiles: files.length,
    bytes: files.reduce((sum, { blob }) => sum + blob.size, 0),
    missing: missing.length,
  };
}
