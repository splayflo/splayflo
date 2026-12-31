import { isRecord } from "@splayflo/flow";
import { directorySink } from "./directorySink";
import type { ExportDirectory, ExportSink } from "./types";

function isExportDirectory(value: unknown): value is ExportDirectory {
  return isRecord(value) && typeof value.getFileHandle === "function";
}

/**
 * Asks for a folder with `showDirectoryPicker` where `host` (the window) has
 * it, and answers a sink writing into that folder; answers `fallback` where
 * it does not (Safari, Firefox). Null when the person cancels the picker.
 * Call it from the click itself: the picker needs the click's activation.
 */
export async function openExportSink(
  host: object,
  fallback: ExportSink
): Promise<ExportSink | null> {
  const picker: unknown = Reflect.get(host, "showDirectoryPicker");
  if (typeof picker !== "function") {
    return fallback;
  }
  let directory: unknown;
  try {
    directory = await Reflect.apply(picker, host, [{ mode: "readwrite" }]);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return null;
    }
    throw error;
  }
  if (!isExportDirectory(directory)) {
    throw new Error(
      "The folder picker answered something that is not a folder"
    );
  }
  return directorySink(directory);
}
