import { isContractRef } from "./isContractRef";
import { isResolvedSetting } from "./isResolvedSetting";
import { isSegmentationGuidance } from "./isSegmentationGuidance";
import { isSubmissionConversation } from "./isSubmissionConversation";
import { isSubmissionInput } from "./isSubmissionInput";
import { isWireRecord } from "./isWireRecord";
import type { SubmissionManifest } from "./operationSubmission";

export function isSubmissionManifest(
  value: unknown
): value is SubmissionManifest {
  if (
    !(
      isWireRecord(value, [
        "version",
        "action",
        "modelRef",
        "operationId",
        "outputModality",
        "contract",
        "mock",
        "inputs",
        "settings",
        "conversation",
        "segmentationGuidance",
      ]) &&
      value.version === 2 &&
      (value.action === undefined ||
        (value.action === "findObjects" && value.outputModality === "text") ||
        (value.action === "replace" && value.outputModality === "image")) &&
      typeof value.modelRef === "string" &&
      value.modelRef.length > 0 &&
      typeof value.operationId === "string" &&
      value.operationId.length > 0 &&
      typeof value.outputModality === "string" &&
      ["text", "image", "video", "audio", "model"].includes(
        value.outputModality
      ) &&
      typeof value.mock === "boolean" &&
      isContractRef(value.contract) &&
      Array.isArray(value.inputs) &&
      value.inputs.every(isSubmissionInput) &&
      Array.isArray(value.settings) &&
      value.settings.every(isResolvedSetting) &&
      (value.segmentationGuidance === undefined ||
        isSegmentationGuidance(value.segmentationGuidance)) &&
      (value.conversation === undefined ||
        isSubmissionConversation(value.conversation))
    )
  ) {
    return false;
  }
  const groups = new Map<string, { rank: number; label: string }>();
  for (const input of value.inputs) {
    if (input.kind !== "text" || input.group === undefined) {
      continue;
    }
    const previous = groups.get(input.group.key);
    if (
      previous &&
      (previous.rank !== input.group.rank ||
        previous.label !== input.group.label)
    ) {
      return false;
    }
    groups.set(input.group.key, input.group);
  }
  return (
    new Set(value.inputs.map((input) => input.inputKey)).size ===
      value.inputs.length &&
    new Set(value.settings.map((setting) => setting.key)).size ===
      value.settings.length
  );
}
