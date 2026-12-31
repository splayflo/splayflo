import { isGenerationAudioTakeSet, isSegmentCutoutMedia } from "@splayflo/sync";
import type { GenerationInputRef } from "@splayflo/wire";
import { isRecord } from "@/types/typeguards";
import { dataOf, nodesOf } from "./graph/graphState";
import type { AgentCanvasRead } from "./types";

/** Read only the current file on the chosen card or its selected History version. */
export function agentNodeMedia(
  context: AgentCanvasRead,
  id: string,
  version?: string,
  output?: "cutout"
) {
  const node = nodesOf(context.graph.doc).get(id);
  if (!node) {
    return null;
  }
  const fields = dataOf(node);
  let value: unknown;
  if (!version && node.get("type") === "media") {
    value = fields?.get("media") ?? fields?.get("image");
  } else if (!version && node.get("type") === "object3d") {
    value = fields?.get("model");
  } else {
    const history = context.tx.readHistory("llm", id);
    if (history.kind === "present") {
      const selected = history.record.versions.find(
        (v) => v.id === (version ?? history.record.selectedVersionId)
      );
      const gen: unknown = selected?.gen;
      const cutout = isRecord(gen) && gen.segmentCutout;
      value =
        output === "cutout"
          ? isSegmentCutoutMedia(cutout)
            ? cutout
            : null
          : selected?.media;
      const takes = selected?.audioTakes;
      if (
        selected &&
        isRecord(value) &&
        value.kind === "audio" &&
        isGenerationAudioTakeSet(takes)
      ) {
        const choices = fields?.get("audioTakeChoices");
        const requested =
          isRecord(choices) && Object.hasOwn(choices, selected.id)
            ? choices[selected.id]
            : undefined;
        const chosen =
          takes.slots.find(
            (s) => s.status === "ready" && s.trackId === requested
          ) ??
          takes.slots.find(
            (s) => s.status === "ready" && s.trackId === takes.primaryTrackId
          );
        if (chosen?.status === "ready") {
          value = chosen.media;
        }
      }
    }
  }
  return normalizeAgentMedia(value);
}
export function normalizeAgentMedia(value: unknown) {
  if (
    !isRecord(value) ||
    typeof value.assetId !== "string" ||
    !/^[a-f0-9]{64}$/u.test(value.assetId)
  ) {
    return null;
  }
  const { assetId, mime, name, size, width, height, durationMs } = value;
  if (
    typeof mime !== "string" ||
    typeof name !== "string" ||
    typeof size !== "number"
  ) {
    return null;
  }
  const facts = { assetId, mime, name, size };
  if (value.kind === "model") {
    return { ...facts, kind: "model" } satisfies GenerationInputRef;
  }
  if (value.kind === "audio" && typeof durationMs === "number") {
    return { ...facts, kind: "audio", durationMs } satisfies GenerationInputRef;
  }
  if (typeof width !== "number" || typeof height !== "number") {
    return null;
  }
  if (value.kind === "video" && typeof durationMs === "number") {
    return {
      ...facts,
      kind: "video",
      width,
      height,
      durationMs,
    } satisfies GenerationInputRef;
  }
  return value.kind === "image" || value.kind === undefined
    ? ({ ...facts, kind: "image", width, height } satisfies GenerationInputRef)
    : null;
}
