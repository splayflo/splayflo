import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import { projectApprovedRecord } from "@splayflo/models/contracts/projectApprovedRecord";
import { REVIEWED_CONTRACTS } from "@splayflo/models/contracts/reviewed/reviewedContracts";
import type {
  HostedModelContract,
  OperationModality,
} from "@splayflo/models/contracts/types";
import { validateHostedModelContract } from "@splayflo/models/contracts/validateHostedModelContract";
import type { ModelSummary } from "@splayflo/models/types";
import { displayRowFor } from "./displayRowFor";
import { projectApprovedModel } from "./projectApprovedModel";

const MODALITIES: readonly OperationModality[] = [
  "text",
  "image",
  "video",
  "audio",
  "model",
];

/**
 * Offline catalog rows built from the same approved records the server serves,
 * one row per model and output modality. It is display-only: there is no
 * discovery here and no server availability, so every row reads available and
 * the server's admission remains the authority. Nothing outside the approved
 * records appears, and an empty grant yields an empty list. Suno rows need
 * an explicit server grant and cannot appear in the client offline fallback.
 */
export function approvedFallbackModels(
  records: readonly HostedModelContract[] = REVIEWED_CONTRACTS.filter(
    ({ modelRef }) => !isSunoAudioModelRef(modelRef)
  )
): ModelSummary[] {
  const rows: ModelSummary[] = [];
  for (const record of records) {
    const decoded = validateHostedModelContract(record);
    if (!decoded.ok) {
      throw new Error(`Invalid hosted contract ${record.modelRef}`);
    }
    const projection = projectApprovedRecord(decoded.model);
    if (!projection) {
      continue;
    }
    const hasImageInput = projection.operations.some(
      (operation) =>
        operation.inputs.sourceImage !== undefined ||
        operation.inputs.references !== undefined ||
        operation.inputs.firstFrame !== undefined ||
        operation.inputs.lastFrame !== undefined ||
        operation.inputs.messageImages !== undefined ||
        operation.inputs.keyframes !== undefined
    );
    for (const modality of MODALITIES) {
      if (
        !projection.operations.some(
          (operation) => operation.output.datatype === modality
        )
      ) {
        continue;
      }
      const base = displayRowFor(decoded.model, modality, hasImageInput);
      if (base) {
        rows.push(
          projectApprovedModel(base, projection, () => ({ state: "available" }))
        );
      }
    }
  }
  return rows;
}
