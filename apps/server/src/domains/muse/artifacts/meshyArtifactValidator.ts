import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { validateMeshyGlb } from "./validateMeshyGlb";

/** Freeze validation policy from the job, including for retries and boot repair. */
export function meshyArtifactValidator(row: VideoJobRow) {
  if (
    row.modality !== "model" ||
    parseDispatchContract(row.dispatchContract)?.endpointId !==
      MESHY_T25_ENDPOINT
  ) {
    return;
  }
  const textured =
    parseAcceptedProvenance(row.acceptedProvenance)?.settings.find(
      ({ key }) => key === "shouldTexture"
    )?.value !== false;
  return (path: string, signal?: AbortSignal) =>
    validateMeshyGlb(Bun.file(path), textured, signal);
}
