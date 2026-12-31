import { deriveChatCapabilities } from "./deriveChatCapabilities";
import { deriveImageCapabilities } from "./deriveImageCapabilities";
import { deriveVideoCapabilities } from "./deriveVideoCapabilities";
import type { ModelCapabilities, ModelPath } from "./types";
import { isRecord } from "./utils/isRecord";

/**
 * `path` is the API that carries the call, and it is the gate: a type with no
 * path here is a model we cannot call, so normalization drops it.
 */
const TYPE_TO_PATH: Readonly<Record<string, ModelPath>> = {
  language: "chat",
  image: "image",
  video: "video",
};

export function deriveModelCapabilities(
  raw: unknown
): ModelCapabilities | undefined {
  if (!isRecord(raw) || typeof raw.type !== "string") {
    return undefined;
  }
  if (!Object.hasOwn(TYPE_TO_PATH, raw.type)) {
    return undefined;
  }
  const path = TYPE_TO_PATH[raw.type];
  if (path === undefined) {
    return undefined;
  }
  if (path === "video") {
    return deriveVideoCapabilities(raw);
  }
  if (path === "chat") {
    return deriveChatCapabilities(raw);
  }
  return deriveImageCapabilities(raw);
}
