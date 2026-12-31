import { normalizeMimeType } from "./normalizeMimeType";

const AUDIO_MIME_ALIASES = new Map([
  ["audio/mp3", "audio/mpeg"],
  ["audio/x-mp3", "audio/mpeg"],
  ["audio/m4a", "audio/mp4"],
  ["audio/x-m4a", "audio/mp4"],
  ["audio/wave", "audio/wav"],
  ["audio/x-wav", "audio/wav"],
  ["audio/vnd.wave", "audio/wav"],
  ["audio/x-pn-wav", "audio/wav"],
]);

const AUDIO_MIME_BY_EXTENSION = new Map([
  [".mp3", "audio/mpeg"],
  [".m4a", "audio/mp4"],
  [".wav", "audio/wav"],
]);

/** Browser MIME reports vary for local audio. Decode still checks the bytes. */
export function getImportedMediaMime(
  file: Pick<File, "type" | "name">
): string {
  const mime = normalizeMimeType(file.type);
  const extension = file.name.match(/\.[^.]+$/)?.[0].toLowerCase() ?? "";
  if (
    mime === "" ||
    mime === "application/octet-stream" ||
    (extension === ".m4a" &&
      (mime === "application/mp4" || mime === "video/mp4"))
  ) {
    return AUDIO_MIME_BY_EXTENSION.get(extension) ?? mime;
  }
  return AUDIO_MIME_ALIASES.get(mime) ?? mime;
}
