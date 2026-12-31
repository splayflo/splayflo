import { DOWNLOAD_GAP_MS, DOWNLOAD_URL_LIFETIME_MS } from "./constants";
import type { ExportSink } from "./types";

/**
 * One download per file, for a browser with no folder picker (Safari,
 * Firefox): a link with `download` set is clicked, and the next file waits
 * `DOWNLOAD_GAP_MS`.
 */
export function downloadSink(
  document: Document,
  sleep: (ms: number) => Promise<void>
): ExportSink {
  return {
    write: async (name, blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
      await sleep(DOWNLOAD_GAP_MS);
    },
  };
}
