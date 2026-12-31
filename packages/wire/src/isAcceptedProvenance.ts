import { isContractRef } from "./isContractRef";
import { isModelFileDecoderWire } from "./isModelFileDecoderWire";
import { isResolvedSetting } from "./isResolvedSetting";
import { isSegmentationGuidance } from "./isSegmentationGuidance";
import { isWireRecord } from "./isWireRecord";
import type { AcceptedProvenance } from "./operationSubmission";

/** A model output is read by the model-file decoder and nothing else reads it. */
function isOutputDecoder(
  datatype: unknown,
  decoder: unknown,
  semantic: unknown,
  encoding: unknown
): boolean {
  if (
    isWireRecord(decoder, ["id", "version", "field"]) &&
    decoder.id === "kie-image-url"
  ) {
    return (
      datatype === "image" &&
      isWireRecord(decoder, ["id", "version"]) &&
      decoder.version === 1 &&
      semantic === undefined &&
      encoding === undefined
    );
  }
  if (
    isWireRecord(decoder, ["id", "version"]) &&
    decoder.id === "kie-suno-tracks"
  ) {
    return (
      datatype === "audio" &&
      decoder.version === 1 &&
      semantic === undefined &&
      encoding === undefined
    );
  }
  if (
    datatype === "audio" ||
    (isWireRecord(decoder, ["id", "version", "field"]) &&
      decoder.id === "audio-url")
  ) {
    return (
      datatype === "audio" &&
      isWireRecord(decoder, ["id", "version", "field"]) &&
      decoder.id === "audio-url" &&
      decoder.version === 1 &&
      decoder.field === "audio"
    );
  }
  if (datatype === "model" || isModelFileDecoderWire(decoder)) {
    return datatype === "model" && isModelFileDecoderWire(decoder);
  }
  return (
    isWireRecord(decoder, ["id", "version", "field"]) &&
    [
      "single-image-url",
      "mask-candidates",
      "sdk-text",
      "openrouter-image-base64",
      "video-url",
      "sdk-image",
    ].includes(String(decoder.id)) &&
    (decoder.id !== "mask-candidates" || datatype === "image") &&
    typeof decoder.version === "number" &&
    Number.isSafeInteger(decoder.version) &&
    decoder.version > 0 &&
    (decoder.field === undefined || typeof decoder.field === "string")
  );
}

export function isAcceptedProvenance(
  value: unknown
): value is AcceptedProvenance {
  if (
    !(
      isWireRecord(value, [
        "version",
        "contract",
        "modelRef",
        "operationId",
        "routePolicy",
        "resolvedRoute",
        "output",
        "inputs",
        "settings",
        "media",
        "requestDigest",
        "segmentationGuidance",
      ]) &&
      value.version === 1 &&
      isContractRef(value.contract) &&
      typeof value.modelRef === "string" &&
      value.modelRef.length > 0 &&
      typeof value.operationId === "string" &&
      value.operationId.length > 0 &&
      (value.resolvedRoute === undefined ||
        typeof value.resolvedRoute === "string") &&
      typeof value.requestDigest === "string" &&
      /^sha256:[0-9a-f]{64}$/.test(value.requestDigest)
    )
  ) {
    return false;
  }
  const route = value.routePolicy;
  if (
    !isWireRecord(route, [
      "kind",
      "endpointId",
      "provider",
      "providers",
      "fallbackOrder",
    ])
  ) {
    return false;
  }
  const validRoute =
    (route.kind === "exact-endpoint" &&
      isWireRecord(route, ["kind", "endpointId"]) &&
      typeof route.endpointId === "string") ||
    (route.kind === "pinned" &&
      isWireRecord(route, ["kind", "provider"]) &&
      typeof route.provider === "string") ||
    (route.kind === "host-managed-core" && isWireRecord(route, ["kind"])) ||
    (route.kind === "reviewed-set" &&
      isWireRecord(route, ["kind", "providers", "fallbackOrder"]) &&
      Array.isArray(route.providers) &&
      route.providers.every((p) => typeof p === "string") &&
      Array.isArray(route.fallbackOrder) &&
      route.fallbackOrder.every((p) => typeof p === "string"));
  const output = value.output;
  return (
    (value.segmentationGuidance === undefined ||
      isSegmentationGuidance(value.segmentationGuidance)) &&
    validRoute &&
    isWireRecord(output, ["datatype", "decoder", "semantic", "encoding"]) &&
    ["text", "image", "video", "audio", "model"].includes(
      String(output.datatype)
    ) &&
    (output.semantic === undefined ||
      output.semantic === "depth-visualization") &&
    (output.encoding === undefined ||
      output.encoding === "marigold-spectral") &&
    isOutputDecoder(
      output.datatype,
      output.decoder,
      output.semantic,
      output.encoding
    ) &&
    Array.isArray(value.inputs) &&
    value.inputs.every(
      (input: unknown) =>
        isWireRecord(input, ["inputKey", "role", "sha256"]) &&
        typeof input.inputKey === "string" &&
        input.inputKey.length > 0 &&
        [
          "sourceImage",
          "references",
          "firstFrame",
          "lastFrame",
          "messageImages",
          "keyframes",
          "sourceVideo",
          "referenceVideos",
          "prompt",
          "context",
          "cameraPath",
        ].includes(String(input.role)) &&
        (input.sha256 === undefined ||
          (typeof input.sha256 === "string" &&
            /^sha256:[0-9a-f]{64}$/.test(input.sha256)))
    ) &&
    Array.isArray(value.settings) &&
    value.settings.every(isResolvedSetting) &&
    Array.isArray(value.media) &&
    value.media.every(
      (media: unknown) =>
        isWireRecord(media, [
          "sha256",
          "mime",
          "bytes",
          "width",
          "height",
          "alpha",
          "conversions",
        ]) &&
        typeof media.sha256 === "string" &&
        /^sha256:[0-9a-f]{64}$/.test(media.sha256) &&
        typeof media.mime === "string" &&
        [media.bytes, media.width, media.height].every(
          (n) => typeof n === "number" && Number.isSafeInteger(n) && n > 0
        ) &&
        (media.alpha === undefined || typeof media.alpha === "boolean") &&
        Array.isArray(media.conversions) &&
        media.conversions.every(
          (conversion: unknown) =>
            isWireRecord(conversion, ["id", "version"]) &&
            conversion.id === "webp-to-png" &&
            conversion.version === 1
        )
    )
  );
}
