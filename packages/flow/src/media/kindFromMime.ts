import type { MediaKind } from "@/assets/types";
import { MODEL_MIME_EXTENSIONS } from "./constants";
import { normalizeMimeType } from "./normalizeMimeType";

export function kindFromMime(mime: string): MediaKind | undefined {
  const normalized = normalizeMimeType(mime);
  if (Object.hasOwn(MODEL_MIME_EXTENSIONS, normalized)) {
    return "model";
  }
  const [type, subtype] = normalized.split("/");
  if (!subtype) {
    return undefined;
  }
  if (type === "image" || type === "audio" || type === "video") {
    return type;
  }
  return undefined;
}
