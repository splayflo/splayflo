import type { OperationContract } from "@splayflo/models";
import type { SubmissionManifest } from "@splayflo/wire";
import { encodeFalOperation } from "@/core/llm/adapters/fal/encodeFalOperation";
import { encodeGatewayMediaOperation } from "./encodeGatewayMediaOperation";
import { encodeKieImageOperation } from "./encodeKieImageOperation";
import { encodeKieSunoAudioOperation } from "./encodeKieSunoAudioOperation";
import { encodeKieVideoOperation } from "./encodeKieVideoOperation";
import { encodeOpenRouterImageOperation } from "./encodeOpenRouterImageOperation";
import { encodeTextOperation } from "./encodeTextOperation";
import type { CheckedImage, CheckedVideo, EncodedOperation } from "./types";
export function encodeOperation(
  contract: OperationContract,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>,
  videos: ReadonlyMap<number, CheckedVideo> = new Map()
): EncodedOperation {
  if (contract.binding.codec === "ai-sdk-messages") {
    return encodeTextOperation(contract, manifest, files);
  }
  if (contract.binding.codec === "openrouter-image-json") {
    return encodeOpenRouterImageOperation(contract, manifest, files);
  }
  if (
    contract.binding.codec === "ai-sdk-image" ||
    contract.binding.codec === "ai-sdk-video"
  ) {
    return encodeGatewayMediaOperation(contract, manifest, files);
  }
  if (contract.binding.codec === "kie-image-json") {
    return encodeKieImageOperation(contract.binding, manifest, files);
  }
  if (contract.binding.codec === "kie-suno-audio-json") {
    return encodeKieSunoAudioOperation(contract, manifest);
  }
  if (contract.binding.codec === "kie-video-json") {
    return encodeKieVideoOperation(contract.binding, manifest, files);
  }
  if (contract.binding.codec !== "fal-json") {
    throw new Error("Codec is unavailable in this preview");
  }
  return encodeFalOperation(contract, manifest, files, videos);
}
