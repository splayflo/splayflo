import type { GenerativeNodeKind } from "./isGenerativeNodeKind";

export function historyVersionMatchesKind(
  version: { text: string; media?: { kind: string } },
  kind: GenerativeNodeKind
): boolean {
  if (kind === "llmText") {
    return version.media === undefined;
  }
  if (kind === "llmImage") {
    return version.media?.kind === "image";
  }
  return version.media?.kind === (kind === "llmAudio" ? "audio" : "video");
}
