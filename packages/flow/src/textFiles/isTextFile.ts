import { normalizeMimeType } from "@/media/normalizeMimeType";
import { TEXT_FILE_EXTENSIONS, TEXT_FILE_MIMES } from "./constants";

/** Whether a dropped or picked file loads into a text editor. */
export function isTextFile(file: File): boolean {
  if (TEXT_FILE_MIMES.includes(normalizeMimeType(file.type))) {
    return true;
  }
  const name = file.name.toLowerCase();
  return TEXT_FILE_EXTENSIONS.some((extension) => name.endsWith(extension));
}
