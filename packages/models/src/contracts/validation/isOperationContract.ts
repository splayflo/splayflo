import {
  IMAGE_ROLES,
  SUPPORTED_STRATEGY_VERSIONS,
} from "@splayflo/models/contracts/constants";
import type { OperationContract } from "@splayflo/models/contracts/types";
import { parseModelRef } from "@splayflo/models/refs/parseModelRef";
import { isApproval } from "./isApproval";
import { isClosedRecord } from "./isClosedRecord";
import { isCodecBinding } from "./isCodecBinding";
import { isEvidence } from "./isEvidence";
import { isImageInput } from "./isImageInput";
import { isOperationConstraints } from "./isOperationConstraints";
import { isOutputContract } from "./isOutputContract";
import { isPositiveInteger } from "./isPositiveInteger";
import { isReferenceVideoInput } from "./isReferenceVideoInput";
import { isRoutePolicy } from "./isRoutePolicy";
import { isSelectionPolicy } from "./isSelectionPolicy";
import { isSettingDomain } from "./isSettingDomain";
import { isTextPolicy } from "./isTextPolicy";
import { isVideoInput } from "./isVideoInput";

export function isOperationContract(
  value: unknown
): value is OperationContract {
  if (
    !isClosedRecord(value, [
      "schemaVersion",
      "contractId",
      "modelRef",
      "operationId",
      "revision",
      "fingerprint",
      "profileRefs",
      "selectionPolicy",
      "strategy",
      "inputs",
      "textPolicy",
      "constraints",
      "settings",
      "binding",
      "routePolicy",
      "output",
      "approval",
      "evidence",
    ])
  ) {
    return false;
  }
  if (
    value.schemaVersion !== 1 ||
    typeof value.modelRef !== "string" ||
    typeof value.operationId !== "string" ||
    !/^[a-z][a-z0-9-]*$/.test(value.operationId) ||
    value.contractId !== `${value.modelRef}#${value.operationId}` ||
    !isPositiveInteger(value.revision) ||
    typeof value.fingerprint !== "string" ||
    !/^sha256:[0-9a-f]{64}$/.test(value.fingerprint)
  ) {
    return false;
  }
  const model = parseModelRef(value.modelRef);
  if (!model || /[\s#]/.test(model.modelId)) {
    return false;
  }
  if (
    !(
      Array.isArray(value.profileRefs) &&
      value.profileRefs.every(
        (profile: unknown) =>
          isClosedRecord(profile, ["id", "revision"]) &&
          typeof profile.id === "string" &&
          profile.id.trim().length > 0 &&
          isPositiveInteger(profile.revision)
      )
    ) ||
    new Set(value.profileRefs.map((profile) => profile.id)).size !==
      value.profileRefs.length
  ) {
    return false;
  }
  const declaredStrategy = value.strategy;
  if (
    !(
      isSelectionPolicy(value.selectionPolicy) &&
      isClosedRecord(declaredStrategy, ["id", "version"]) &&
      Object.entries(SUPPORTED_STRATEGY_VERSIONS).some(
        ([id, versions]) =>
          id === declaredStrategy.id &&
          versions.some((version) => version === declaredStrategy.version)
      )
    )
  ) {
    return false;
  }
  if (
    !(
      isClosedRecord(value.inputs, [
        ...IMAGE_ROLES,
        "sourceVideo",
        "referenceVideos",
        "cameraPath",
      ]) &&
      Object.entries(value.inputs).every(([role, input]) =>
        role === "referenceVideos"
          ? isReferenceVideoInput(input)
          : role === "sourceVideo"
            ? isVideoInput(input)
            : isImageInput(input) &&
              input.datatype ===
                (role === "cameraPath" ? "cameraPath" : "image")
      ) &&
      isTextPolicy(value.textPolicy)
    )
  ) {
    return false;
  }
  const inputs = value.inputs;
  const roles = Object.keys(inputs);
  const source = inputs.sourceImage;
  const first = inputs.firstFrame;
  const strategy = declaredStrategy.id;
  switch (strategy) {
    case "message-content":
      if (
        value.textPolicy.kind !== "messages" ||
        roles.some((role) => role !== "messageImages") ||
        (inputs.messageImages !== undefined &&
          (!isImageInput(inputs.messageImages) ||
            inputs.messageImages.shape !== "ordered-array"))
      ) {
        return false;
      }
      break;
    case "text-prompt":
      if (value.textPolicy.kind !== "prompt" || roles.length !== 0) {
        return false;
      }
      break;
    case "reference-video":
      if (
        roles.length !== 2 ||
        value.textPolicy.kind !== "prompt" ||
        value.textPolicy.requirement !== "required" ||
        !isImageInput(inputs.references) ||
        inputs.references.datatype !== "image" ||
        inputs.references.shape !== "ordered-array" ||
        inputs.references.minCount !== 0 ||
        !isReferenceVideoInput(inputs.referenceVideos)
      ) {
        return false;
      }
      break;
    case "reference-images":
      if (
        value.textPolicy.kind !== "prompt" ||
        roles.length !== 1 ||
        !isImageInput(inputs.references) ||
        inputs.references.shape !== "ordered-array"
      ) {
        return false;
      }
      break;
    case "keyframes":
      if (
        value.textPolicy.kind !== "prompt" ||
        roles.length !== 1 ||
        !isImageInput(inputs.keyframes) ||
        inputs.keyframes.shape !== "ordered-array"
      ) {
        return false;
      }
      break;
    case "boundary-frames":
      if (
        value.textPolicy.kind !== "prompt" ||
        roles.length === 0 ||
        roles.some((role) => role !== "firstFrame" && role !== "lastFrame") ||
        !Object.values(inputs).every(
          (input) => isImageInput(input) && input.shape === "scalar"
        )
      ) {
        return false;
      }
      break;
    case "camera-motion":
      if (
        value.textPolicy.kind !== "prompt" ||
        roles.length !== 2 ||
        !isImageInput(first) ||
        first.shape !== "scalar" ||
        first.minCount !== 1 ||
        !isImageInput(inputs.cameraPath) ||
        inputs.cameraPath.datatype !== "cameraPath"
      ) {
        return false;
      }
      break;
    case "single-image":
      if (
        value.textPolicy.kind === "messages" ||
        roles.length !== 1 ||
        !isImageInput(source) ||
        source.shape !== "scalar" ||
        source.minCount !== 1
      ) {
        return false;
      }
      break;
    case "single-video":
      if (
        value.textPolicy.kind === "messages" ||
        roles.length !== 1 ||
        !isVideoInput(inputs.sourceVideo)
      ) {
        return false;
      }
      break;
    default:
      return false;
  }
  if (
    !(
      isOperationConstraints(value.constraints) &&
      isClosedRecord(
        value.settings,
        Object.keys(
          typeof value.settings === "object" && value.settings !== null
            ? value.settings
            : {}
        )
      ) &&
      Object.values(value.settings).every(isSettingDomain)
    ) ||
    Object.keys(value.settings).some(
      (key) => !/^[a-zA-Z][a-zA-Z0-9]*$/.test(key)
    ) ||
    !isCodecBinding(value.binding) ||
    !isRoutePolicy(value.routePolicy) ||
    !isOutputContract(value.output) ||
    !isApproval(value.approval)
  ) {
    return false;
  }
  if (
    !(Array.isArray(value.evidence) && value.evidence.every(isEvidence)) ||
    new Set(value.evidence.map((item) => item.id)).size !==
      value.evidence.length ||
    (value.approval.state === "approved" && value.evidence.length === 0)
  ) {
    return false;
  }
  const constraints = value.constraints;
  const settings = value.settings;
  if (
    IMAGE_ROLES.some(
      (role) => constraints[role] !== undefined && !roles.includes(role)
    ) ||
    (constraints.referenceVideos !== undefined) !==
      roles.includes("referenceVideos") ||
    (constraints.sourceVideo !== undefined) !== roles.includes("sourceVideo") ||
    (value.constraints.cameraPath !== undefined) !==
      roles.includes("cameraPath") ||
    (value.constraints.seed !== undefined &&
      !Object.hasOwn(value.settings, "seed"))
  ) {
    return false;
  }
  const binding = value.binding;
  if (
    Object.keys(binding.settingFields).length !==
      Object.keys(value.settings).length ||
    Object.keys(binding.settingFields).some(
      (key) => !Object.hasOwn(settings, key)
    ) ||
    binding.conversions.some((conversion) =>
      conversion.roles.some((role) => !roles.includes(role))
    )
  ) {
    return false;
  }
  if (binding.codec === "kie-image-json") {
    return (
      model.host === "kie" &&
      model.modelId ===
        (binding.endpointId === "nano-banana-2-1"
          ? "nano-banana-2-1"
          : "minimax-h3-image") &&
      value.routePolicy.kind === "exact-endpoint" &&
      value.routePolicy.endpointId === binding.endpointId &&
      value.output.decoder.id === "kie-image-url" &&
      value.textPolicy.kind === "prompt" &&
      value.textPolicy.requirement === "required" &&
      ((strategy === "text-prompt" &&
        binding.roleFields.references === undefined) ||
        (strategy === "reference-images" &&
          binding.roleFields.references !== undefined &&
          isImageInput(inputs.references) &&
          inputs.references.minCount === 1))
    );
  }
  if (binding.codec === "kie-suno-audio-json") {
    return (
      model.host === "kie" &&
      model.modelId === binding.endpointId &&
      value.routePolicy.kind === "exact-endpoint" &&
      value.routePolicy.endpointId === binding.endpointId &&
      value.output.datatype === "audio" &&
      value.output.decoder.id === "kie-suno-tracks" &&
      strategy === "text-prompt" &&
      value.textPolicy.kind === "prompt" &&
      value.textPolicy.requirement === "required"
    );
  }
  if (binding.codec === "kie-video-json") {
    return (
      model.host === "kie" &&
      model.modelId === binding.endpointId &&
      value.routePolicy.kind === "exact-endpoint" &&
      value.routePolicy.endpointId === binding.endpointId &&
      value.output.decoder.id === "video-url" &&
      value.output.datatype === "video" &&
      value.textPolicy.kind === "prompt" &&
      (strategy === "text-prompt" ||
        strategy === "reference-images" ||
        strategy === "boundary-frames") &&
      ["references", "firstFrame", "lastFrame"].every(
        (role) =>
          roles.includes(role) === Object.hasOwn(binding.roleFields, role)
      ) &&
      (strategy !== "boundary-frames" ||
        (isSettingDomain(settings.resolution) &&
          settings.resolution.values?.every(
            (resolution) => resolution === "480p" || resolution === "720p"
          ) === true))
    );
  }
  if (binding.codec === "fal-json") {
    if (
      model.host !== "fal" ||
      value.routePolicy.kind !== "exact-endpoint" ||
      value.routePolicy.endpointId !== binding.endpointId ||
      strategy === "message-content"
    ) {
      return false;
    }
    const expectedRoles = [
      ...roles,
      ...(value.textPolicy.kind === "prompt" ? ["prompt"] : []),
    ];
    if (
      Object.keys(binding.roleFields).length !== expectedRoles.length ||
      expectedRoles.some((role) => !Object.hasOwn(binding.roleFields, role))
    ) {
      return false;
    }
    const fields = [
      ...Object.values(binding.roleFields),
      ...Object.values(binding.settingFields),
      ...Object.values(binding.guidanceFields ?? {}),
    ];
    if (
      new Set(fields).size !== fields.length ||
      (binding.outputCountField !== undefined &&
        fields.includes(binding.outputCountField))
    ) {
      return false;
    }
    if (
      binding.durationFormat !== undefined &&
      !Object.hasOwn(value.settings, "duration")
    ) {
      return false;
    }
    if (binding.guidanceFields !== undefined && strategy !== "single-image") {
      return false;
    }
    if (value.output.datatype === "audio") {
      return (
        value.output.decoder.id === "audio-url" && strategy === "text-prompt"
      );
    }
    if (value.output.datatype === "model") {
      // A model is made from one picture: only that strategy carries it.
      return (
        value.output.decoder.id === "model-file" && strategy === "single-image"
      );
    }
    return value.output.datatype === "image"
      ? (value.output.decoder.id === "single-image-url" ||
          value.output.decoder.id === "mask-candidates") &&
          !(
            strategy === "boundary-frames" ||
            strategy === "camera-motion" ||
            strategy === "reference-video" ||
            strategy === "single-video"
          )
      : value.output.datatype === "video" &&
          value.output.decoder.id === "video-url" &&
          strategy !== "single-image";
  }
  if (
    model.host === "fal" ||
    model.host === "kie" ||
    value.routePolicy.kind === "exact-endpoint"
  ) {
    return false;
  }
  if (binding.codec === "openrouter-image-json") {
    return (
      model.host === "openrouter" &&
      (strategy === "reference-images" || strategy === "text-prompt") &&
      value.output.decoder.id === "openrouter-image-base64"
    );
  }
  if (binding.codec === "ai-sdk-messages") {
    return (
      strategy === "message-content" &&
      (value.output.decoder.id === "sdk-text" ||
        value.output.decoder.id === "sdk-image")
    );
  }
  if (model.host !== "vercel") {
    return false;
  }
  return binding.codec === "ai-sdk-image"
    ? (strategy === "text-prompt" || strategy === "reference-images") &&
        value.output.decoder.id === "sdk-image"
    : (strategy === "text-prompt" || strategy === "boundary-frames") &&
        value.output.decoder.id === "video-url";
}
