import type { LlmModality } from "../types";

export function isLlmModality(value: string): value is LlmModality {
  return (
    value === "text" ||
    value === "image" ||
    value === "video" ||
    value === "audio" ||
    value === "model"
  );
}
