import { SUPPORTED_DECODER_VERSIONS } from "@splayflo/models/contracts/constants";
import type { OutputContract } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isModelFileDecoder } from "./isModelFileDecoder";
export function isOutputContract(value: unknown): value is OutputContract {
  if (
    !(
      isClosedRecord(value, ["datatype", "decoder", "semantic", "encoding"]) &&
      (value.datatype === "text" ||
        value.datatype === "image" ||
        value.datatype === "audio" ||
        value.datatype === "video" ||
        value.datatype === "model")
    )
  ) {
    return false;
  }
  if (value.datatype === "audio") {
    return (
      isClosedRecord(value.decoder, ["id", "version", "field"]) &&
      value.decoder.version === 1 &&
      ((value.decoder.id === "audio-url" && value.decoder.field === "audio") ||
        (value.decoder.id === "kie-suno-tracks" &&
          isClosedRecord(value.decoder, ["id", "version"]))) &&
      value.semantic === undefined &&
      value.encoding === undefined
    );
  }
  const readsModelFile =
    typeof value.decoder === "object" &&
    value.decoder !== null &&
    "id" in value.decoder &&
    value.decoder.id === "model-file";
  if (value.datatype === "model" || readsModelFile) {
    // A model output and the model-file decoder belong together, and the
    // decoder carries members of its own.
    return (
      value.datatype === "model" &&
      isModelFileDecoder(value.decoder) &&
      value.semantic === undefined &&
      value.encoding === undefined
    );
  }
  const decoder = value.decoder;
  if (
    !(
      isClosedRecord(decoder, ["id", "version", "field"]) &&
      Object.entries(SUPPORTED_DECODER_VERSIONS).some(
        ([id, versions]) =>
          id === decoder.id &&
          versions.some((version) => version === decoder.version)
      )
    )
  ) {
    return false;
  }
  if (decoder.id === "kie-image-url") {
    return (
      value.datatype === "image" &&
      isClosedRecord(decoder, ["id", "version"]) &&
      value.semantic === undefined &&
      value.encoding === undefined
    );
  }
  if (
    decoder.id === "single-image-url" || decoder.id === "mask-candidates"
      ? typeof decoder.field !== "string" ||
        !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(decoder.field)
      : decoder.field !== undefined
  ) {
    return false;
  }
  if (
    value.datatype === "text"
      ? decoder.id !== "sdk-text"
      : value.datatype === "video"
        ? decoder.id !== "video-url"
        : ![
            "single-image-url",
            "mask-candidates",
            "sdk-image",
            "openrouter-image-base64",
          ].includes(String(decoder.id))
  ) {
    return false;
  }
  return (
    (value.semantic === undefined ||
      (value.semantic === "depth-visualization" &&
        value.datatype === "image")) &&
    (value.encoding === undefined ||
      (value.encoding === "marigold-spectral" &&
        value.semantic === "depth-visualization"))
  );
}
