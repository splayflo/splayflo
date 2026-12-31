import {
  isFlowCanvasSnapshot,
  isRecord,
  parseHistoryKey,
} from "@splayflo/flow";
import {
  CANVAS_EXPORT_FORMAT,
  CANVAS_EXPORT_MANIFEST_FILE,
} from "@/canvasExport/constants";
import type { CanvasImportFile, CanvasImportRead } from "./types";

type MediaEntry = { assetId: string; file: string; type: string };

function isMediaEntry(value: unknown): value is MediaEntry {
  return (
    isRecord(value) &&
    typeof value.assetId === "string" &&
    typeof value.file === "string" &&
    typeof value.type === "string"
  );
}

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

/**
 * A manifest's histories, keyed by node id, or the reason they cannot be:
 * every key must be a history key (`parseHistoryKey`) of the export's own
 * canvas, as the export writes them. The records themselves are not judged
 * here: `prepareCanvasForAdoption` reads each as the local kind does.
 */
function recordsByNode(
  value: unknown,
  canvasId: string
): Record<string, unknown> | string {
  if (!isRecord(value)) {
    return "its histories are not records";
  }
  // Node IDs such as __proto__ must become own keys for adoption.
  const records: [string, unknown][] = [];
  for (const [key, record] of Object.entries(value)) {
    const owner = parseHistoryKey(key);
    if (owner === null || owner.canvasId !== canvasId) {
      return `it holds a history under ${key}, which is no history of the canvas`;
    }
    records.push([owner.nodeId, record]);
  }
  return Object.fromEntries(records);
}

function unreadable(detail: string): CanvasImportRead {
  return { kind: "refused", reason: "unreadable", detail };
}

/**
 * Reads `manifest.json` and the adjacent media files written by
 * `canvasExport/exportCanvas.ts`. Reject a manifest with the wrong format,
 * an invalid snapshot or invalid history containers or keys. Older canvases
 * can omit `chatHistories`. `prepareCanvasForAdoption` reads the individual
 * history records later. Match media to selected files by name and report
 * missing files alongside assets unavailable at export time. Treat a
 * non-string canvas name as absent.
 */
export async function readCanvasImport(
  files: readonly File[]
): Promise<CanvasImportRead> {
  const manifestFile = files.find(
    (file) => file.name === CANVAS_EXPORT_MANIFEST_FILE
  );
  if (manifestFile === undefined) {
    return { kind: "refused", reason: "no-manifest" };
  }
  let manifest: unknown;
  try {
    manifest = JSON.parse(await manifestFile.text());
  } catch (error) {
    return unreadable(
      `${CANVAS_EXPORT_MANIFEST_FILE} is not JSON: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  if (!isRecord(manifest) || manifest.format !== CANVAS_EXPORT_FORMAT) {
    return unreadable(`it is not a ${CANVAS_EXPORT_FORMAT} manifest`);
  }
  const { canvasId, snapshot, media } = manifest;
  if (typeof canvasId !== "string" || canvasId.length === 0) {
    return unreadable("it names no canvas id");
  }
  if (!isFlowCanvasSnapshot(snapshot)) {
    return unreadable("its snapshot is not a canvas");
  }
  const llm = recordsByNode(manifest.llmHistories, canvasId);
  const textEditor = recordsByNode(manifest.textEditorHistories, canvasId);
  // A manifest from before chat nodes has no `chatHistories`: none.
  const chat = recordsByNode(manifest.chatHistories ?? {}, canvasId);
  if (typeof llm === "string") {
    return unreadable(llm);
  }
  if (typeof textEditor === "string") {
    return unreadable(textEditor);
  }
  if (typeof chat === "string") {
    return unreadable(chat);
  }
  if (!(Array.isArray(media) && media.every(isMediaEntry))) {
    return unreadable("its media list is not a list of files");
  }
  const notHeld = manifest.missing ?? [];
  if (!isStringList(notHeld)) {
    return unreadable("its missing list is not a list of asset ids");
  }

  const matched: CanvasImportFile[] = [];
  const missing: string[] = [];
  for (const entry of media) {
    const file = files.find((picked) => picked.name === entry.file);
    if (file === undefined) {
      missing.push(entry.file);
    } else {
      matched.push({ assetId: entry.assetId, type: entry.type, file });
    }
  }
  return {
    kind: "read",
    canvasId,
    name: typeof manifest.name === "string" ? manifest.name : null,
    snapshot,
    records: { llm, textEditor, chat },
    files: matched,
    missing: [...missing, ...notHeld],
  };
}
