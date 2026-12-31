import { isGenerativeNodeKind } from "./isGenerativeNodeKind";

export function generativeOutDatatype(
  kind: string | undefined
): "markdown" | "image" | "video" | "audio" | undefined {
  if (!isGenerativeNodeKind(kind)) {
    return undefined;
  }
  if (kind === "llmText") {
    return "markdown";
  }
  if (kind === "llmImage") {
    return "image";
  }
  return kind === "llmAudio" ? "audio" : "video";
}
