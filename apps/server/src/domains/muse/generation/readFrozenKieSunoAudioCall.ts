import { SUNO_AUDIO_CONTRACTS } from "@splayflo/models/contracts/models/kie/sunoAudio";
import type { AcceptedProvenance, SubmissionManifest } from "@splayflo/wire";
import { encodeKieSunoAudioOperation } from "@/core/llm/contracts/encodeKieSunoAudioOperation";
import type { EncodedKieSunoAudioOperation } from "@/core/llm/contracts/types";

/** Restore only the pinned V6 contract and the exact body encoded at admission. */
export function readFrozenKieSunoAudioCall(
  value: unknown,
  manifest: SubmissionManifest,
  provenance: AcceptedProvenance
): EncodedKieSunoAudioOperation | null {
  const operation = SUNO_AUDIO_CONTRACTS.find(
    ({ modelRef }) => modelRef === manifest.modelRef
  )?.operations.find(({ operationId }) => operationId === manifest.operationId);
  if (
    operation?.binding.codec !== "kie-suno-audio-json" ||
    operation.contractId !== manifest.contract.contractId ||
    operation.fingerprint !== manifest.contract.fingerprint ||
    operation.revision !== manifest.contract.revision ||
    !Bun.deepEquals(operation.output, provenance.output, true) ||
    !Bun.deepEquals(manifest.settings, provenance.settings, true) ||
    provenance.media.length !== 0 ||
    provenance.segmentationGuidance !== undefined ||
    !Bun.deepEquals(
      manifest.inputs.map(({ inputKey, role }) => ({ inputKey, role })),
      provenance.inputs,
      true
    )
  ) {
    return null;
  }
  const expected = encodeKieSunoAudioOperation(operation, manifest);
  return Bun.deepEquals(value, expected, true) ? expected : null;
}
