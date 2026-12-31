import { KIE_GROK_VIDEO_CONTRACT } from "@splayflo/models/contracts/models/kie/grokImagineVideo15";
import type { SubmissionManifest } from "@splayflo/wire";
import { encodeKieVideoOperation } from "@/core/llm/contracts/encodeKieVideoOperation";
import type {
  CheckedImage,
  EncodedKieVideoOperation,
} from "@/core/llm/contracts/types";

/** Compare the restored body and image slots with the admitted codec version. */
export function readFrozenKieVideoCall(
  value: unknown,
  manifest: SubmissionManifest,
  files: ReadonlyMap<number, CheckedImage>
): EncodedKieVideoOperation | null {
  const operation = KIE_GROK_VIDEO_CONTRACT.operations.find(
    ({ operationId }) => operationId === manifest.operationId
  );
  if (
    manifest.modelRef !== KIE_GROK_VIDEO_CONTRACT.modelRef ||
    operation?.binding.codec !== "kie-video-json" ||
    operation.fingerprint !== manifest.contract.fingerprint ||
    operation.revision !== manifest.contract.revision
  ) {
    return null;
  }
  const expected = encodeKieVideoOperation(operation.binding, manifest, files);
  return Bun.deepEquals(value, expected, true) ? expected : null;
}
