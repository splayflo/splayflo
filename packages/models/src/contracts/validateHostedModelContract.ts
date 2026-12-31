import { parseModelRef } from "@splayflo/models/refs/parseModelRef";
import { canonicalizeJson } from "./canonicalizeJson";
import type {
  HostedModelContract,
  OperationContract,
  RoutingIssue,
} from "./types";
import { validateOperationContract } from "./validateOperationContract";
import { isClosedRecord } from "./validation/isClosedRecord";
import { isSelectionPolicy } from "./validation/isSelectionPolicy";

export function validateHostedModelContract(
  value: unknown
):
  | { ok: true; model: HostedModelContract }
  | { ok: false; issues: readonly RoutingIssue[] } {
  const issues: RoutingIssue[] = [];
  if (
    !isClosedRecord(value, [
      "modelRef",
      "display",
      "node",
      "selectionPolicy",
      "operations",
    ]) ||
    typeof value.modelRef !== "string" ||
    !parseModelRef(value.modelRef) ||
    !isClosedRecord(value.display, ["name", "vendor"]) ||
    typeof value.display.name !== "string" ||
    value.display.name.trim().length === 0 ||
    (value.display.vendor !== undefined &&
      (typeof value.display.vendor !== "string" ||
        value.display.vendor.trim().length === 0)) ||
    (value.node !== undefined &&
      (typeof value.node !== "string" || value.node.trim().length === 0)) ||
    !isSelectionPolicy(value.selectionPolicy) ||
    !Array.isArray(value.operations) ||
    value.operations.length === 0
  ) {
    return {
      ok: false,
      issues: [
        {
          code: "model_unapproved",
          inputKeys: [],
          message:
            "Invalid hosted model identity, display, unique output selection policy or operations",
        },
      ],
    };
  }
  const selectionPolicy = {
    outputs: [...value.selectionPolicy.outputs].sort((a, b) =>
      a.modality < b.modality ? -1 : a.modality > b.modality ? 1 : 0
    ),
  };
  const policyJson = canonicalizeJson(selectionPolicy);
  const operations: OperationContract[] = [];
  const ids = new Set<string>();
  for (const item of value.operations) {
    const decoded = validateOperationContract(item);
    if (!decoded.ok) {
      issues.push(...decoded.issues);
      continue;
    }
    const operation = decoded.contract;
    if (
      operation.modelRef !== value.modelRef ||
      ids.has(operation.operationId)
    ) {
      issues.push({
        code: "model_unapproved",
        inputKeys: [],
        message: `Operation ${operation.contractId} belongs to another model or duplicates an operation identity`,
      });
    }
    if (policyJson !== canonicalizeJson(operation.selectionPolicy)) {
      issues.push({
        code: "model_unapproved",
        inputKeys: [],
        message: `Operation ${operation.contractId} has a different effective selection policy`,
      });
    }
    if (
      operation.profileRefs.some(
        (profile) =>
          profile.revision !== 1 ||
          profile.id !== operation.strategy.id ||
          !["reference-images", "boundary-frames", "camera-motion"].includes(
            profile.id
          )
      )
    ) {
      issues.push({
        code: "model_unapproved",
        inputKeys: [],
        message: `Operation ${operation.contractId} has an unsupported or conflicting profile reference`,
      });
    }
    ids.add(operation.operationId);
    operations.push(operation);
  }
  for (const branch of selectionPolicy.outputs) {
    for (const [intent, id] of [
      ["default", branch.defaultOperationId],
      ["image", branch.imageOperationId],
      ["camera", branch.cameraOperationId],
      ["keyframes", branch.keyframesOperationId],
      ["references", branch.referenceOperationId],
      ["transition", branch.transitionOperationId],
    ]) {
      if (id === undefined) {
        continue;
      }
      const target = operations.find(
        (operation) => operation.operationId === id
      );
      if (
        !target ||
        target.output.datatype !== branch.modality ||
        (intent === "image" &&
          !Object.values(target.inputs).some(
            (input) => input?.datatype === "image"
          )) ||
        (intent === "camera" && target.inputs.cameraPath === undefined) ||
        (intent === "keyframes" && target.inputs.keyframes === undefined) ||
        (intent === "references" && target.inputs.references === undefined) ||
        (intent === "transition" &&
          (target.inputs.firstFrame?.minCount !== 1 ||
            target.inputs.lastFrame?.minCount !== 1))
      ) {
        issues.push({
          code: "model_unapproved",
          inputKeys: [],
          message: `Selection ${branch.modality}/${intent} references missing or incompatible operation ${id}`,
        });
      }
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    model: {
      modelRef: value.modelRef,
      display: {
        name: value.display.name,
        ...(typeof value.display.vendor === "string"
          ? { vendor: value.display.vendor }
          : {}),
      },
      ...(typeof value.node === "string" ? { node: value.node } : {}),
      selectionPolicy,
      operations,
    },
  };
}
