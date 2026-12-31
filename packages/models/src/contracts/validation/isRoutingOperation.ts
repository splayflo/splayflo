import type { RoutingOperation } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isImageInput } from "./isImageInput";
import { isOperationConstraints } from "./isOperationConstraints";
import { isOutputContract } from "./isOutputContract";
import { isPositiveInteger } from "./isPositiveInteger";
import { isReferenceVideoInput } from "./isReferenceVideoInput";
import { isSelectionPolicy } from "./isSelectionPolicy";
import { isSettingDomain } from "./isSettingDomain";
import { isTextPolicy } from "./isTextPolicy";
import { isVideoInput } from "./isVideoInput";

/** Private preview exposes only implemented semantic strategies. */
export function isRoutingOperation(value: unknown): value is RoutingOperation {
  if (
    !isClosedRecord(value, [
      "modelRef",
      "operationId",
      "contract",
      "selectionPolicy",
      "strategy",
      "inputs",
      "textPolicy",
      "constraints",
      "settings",
      "output",
    ])
  ) {
    return false;
  }
  const contract = value.contract;
  const inputs = value.inputs;
  if (
    !(
      typeof value.modelRef === "string" &&
      typeof value.operationId === "string" &&
      value.operationId.length > 0 &&
      isClosedRecord(contract, ["contractId", "revision", "fingerprint"]) &&
      contract.contractId === `${value.modelRef}#${value.operationId}` &&
      isPositiveInteger(contract.revision) &&
      typeof contract.fingerprint === "string" &&
      /^sha256:[0-9a-f]{64}$/.test(contract.fingerprint) &&
      isSelectionPolicy(value.selectionPolicy) &&
      isClosedRecord(value.strategy, ["id", "version"]) &&
      (value.strategy.id === "single-image" ||
        value.strategy.id === "single-video" ||
        value.strategy.id === "reference-video" ||
        value.strategy.id === "message-content" ||
        value.strategy.id === "text-prompt" ||
        value.strategy.id === "reference-images" ||
        value.strategy.id === "boundary-frames" ||
        value.strategy.id === "camera-motion" ||
        value.strategy.id === "keyframes") &&
      value.strategy.version === 1 &&
      isClosedRecord(inputs, [
        "sourceImage",
        "sourceVideo",
        "referenceVideos",
        "messageImages",
        "references",
        "firstFrame",
        "lastFrame",
        "keyframes",
        "cameraPath",
      ]) &&
      isTextPolicy(value.textPolicy) &&
      isOperationConstraints(value.constraints) &&
      isOutputContract(value.output) &&
      isClosedRecord(
        value.settings,
        Object.keys(
          typeof value.settings === "object" && value.settings !== null
            ? value.settings
            : {}
        )
      ) &&
      Object.values(value.settings).every(isSettingDomain)
    )
  ) {
    return false;
  }
  if (
    value.strategy.id !== "reference-video" &&
    inputs.referenceVideos !== undefined
  ) {
    return false;
  }
  if (value.strategy.id === "single-image") {
    if (
      !isImageInput(inputs.sourceImage) ||
      inputs.sourceImage.shape !== "scalar" ||
      inputs.sourceImage.minCount !== 1 ||
      inputs.messageImages !== undefined ||
      value.textPolicy.kind === "messages"
    ) {
      return false;
    }
  } else if (value.strategy.id === "message-content") {
    if (
      value.textPolicy.kind !== "messages" ||
      inputs.sourceImage !== undefined ||
      (inputs.messageImages !== undefined &&
        (!isImageInput(inputs.messageImages) ||
          inputs.messageImages.shape !== "ordered-array"))
    ) {
      return false;
    }
  } else if (value.strategy.id === "reference-video") {
    if (
      value.output.datatype !== "video" ||
      value.textPolicy.kind !== "prompt" ||
      value.textPolicy.requirement !== "required" ||
      Object.keys(inputs).length !== 2 ||
      !isImageInput(inputs.references) ||
      inputs.references.datatype !== "image" ||
      inputs.references.shape !== "ordered-array" ||
      inputs.references.minCount !== 0 ||
      !isReferenceVideoInput(inputs.referenceVideos) ||
      !value.constraints.referenceVideos
    ) {
      return false;
    }
  } else if (value.strategy.id === "reference-images") {
    if (
      value.textPolicy.kind !== "prompt" ||
      Object.keys(inputs).length !== 1 ||
      !isImageInput(inputs.references) ||
      inputs.references.shape !== "ordered-array"
    ) {
      return false;
    }
  } else if (value.strategy.id === "boundary-frames") {
    if (
      value.textPolicy.kind !== "prompt" ||
      Object.keys(inputs).length === 0 ||
      Object.entries(inputs).some(
        ([role, input]) =>
          !(
            ["firstFrame", "lastFrame"].includes(role) && isImageInput(input)
          ) || input.shape !== "scalar"
      )
    ) {
      return false;
    }
  } else if (value.strategy.id === "keyframes") {
    if (
      value.textPolicy.kind !== "prompt" ||
      Object.keys(inputs).length !== 1 ||
      !isImageInput(inputs.keyframes) ||
      inputs.keyframes.shape !== "ordered-array"
    ) {
      return false;
    }
  } else if (value.strategy.id === "camera-motion") {
    if (
      value.textPolicy.kind !== "prompt" ||
      Object.keys(inputs).length !== 2 ||
      !isImageInput(inputs.firstFrame) ||
      inputs.firstFrame.minCount !== 1 ||
      inputs.firstFrame.shape !== "scalar" ||
      !isImageInput(inputs.cameraPath) ||
      inputs.cameraPath.datatype !== "cameraPath" ||
      !value.constraints.cameraPath
    ) {
      return false;
    }
  } else if (value.strategy.id === "single-video") {
    if (
      value.textPolicy.kind === "messages" ||
      Object.keys(inputs).length !== 1 ||
      !isVideoInput(inputs.sourceVideo) ||
      !value.constraints.sourceVideo
    ) {
      return false;
    }
  } else if (
    value.textPolicy.kind !== "prompt" ||
    Object.keys(inputs).length > 0
  ) {
    return false;
  }
  const settings = value.settings;
  const strategyId = value.strategy.id;
  return Object.keys(value.constraints).every(
    (key) =>
      (key === "sourceImage" && strategyId === "single-image") ||
      (key === "referenceVideos" && strategyId === "reference-video") ||
      (key === "sourceVideo" && strategyId === "single-video") ||
      (key === "messageImages" &&
        strategyId === "message-content" &&
        inputs.messageImages !== undefined) ||
      ([
        "references",
        "firstFrame",
        "lastFrame",
        "keyframes",
        "cameraPath",
      ].includes(key) &&
        Object.hasOwn(inputs, key)) ||
      key === "request" ||
      (key === "seed" && Object.hasOwn(settings, "seed"))
  );
}
