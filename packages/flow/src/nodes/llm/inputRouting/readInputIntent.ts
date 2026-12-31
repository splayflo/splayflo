import type { InputIntent } from "@splayflo/models/contracts/types";
import { isRecord } from "@/utils/isRecord";

export function readInputIntent(data: unknown): InputIntent {
  if (
    !(isRecord(data) && isRecord(data.llmInputIntent)) ||
    data.llmInputIntent.version !== 1
  ) {
    return { kind: "automatic" };
  }
  const intent = data.llmInputIntent.intent;
  if (!isRecord(intent)) {
    return { kind: "automatic" };
  }
  if (intent.kind === "excluded") {
    return { kind: "excluded" };
  }
  if (intent.kind === "explicit") {
    const role = intent.role;
    if (
      role === "sourceImage" ||
      role === "sourceVideo" ||
      role === "referenceVideos" ||
      role === "references" ||
      role === "firstFrame" ||
      role === "lastFrame" ||
      role === "keyframes" ||
      role === "messageImages" ||
      role === "cameraPath" ||
      role === "prompt" ||
      role === "context"
    ) {
      return { kind: "explicit", role };
    }
  }
  return { kind: "automatic" };
}
