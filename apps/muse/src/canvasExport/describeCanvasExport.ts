import type { CanvasExportSummary } from "./types";

/** Report missing files even when the manifest itself was saved. */
export function describeCanvasExport(summary: CanvasExportSummary): {
  tone: "success" | "warning";
  title: string;
  description: string;
} {
  const canvas = summary.name === null ? "the canvas" : `"${summary.name}"`;
  const megabytes = (summary.bytes / 1e6).toFixed(1);
  const nodes = summary.nodes === 1 ? "1 node" : `${summary.nodes} nodes`;
  const histories =
    summary.histories === 1
      ? "1 node history"
      : `${summary.histories} node histories`;
  const files =
    summary.mediaFiles === 1
      ? "1 media file"
      : `${summary.mediaFiles} media files`;
  const counts = `${nodes}, ${histories}, ${files} (${megabytes} MB)`;
  return summary.missing === 0
    ? { tone: "success", title: `Exported ${canvas}`, description: counts }
    : {
        tone: "warning",
        title: `Exported ${canvas} without ${summary.missing} media ${summary.missing === 1 ? "file" : "files"}`,
        description: `${counts}. To include the missing media, export again from a device that has the original files.`,
      };
}
