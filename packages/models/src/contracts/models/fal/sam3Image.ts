import raw from "@splayflo/models/contracts/fixtures/sam3ImageCandidate.json";
import type { HostedModelContract } from "@splayflo/models/contracts/types";
import { validateOperationContract } from "@splayflo/models/contracts/validateOperationContract";

const decoded = validateOperationContract(raw);
if (!decoded.ok) {
  throw new Error(
    `Invalid SAM 3 Image candidate: ${decoded.issues.map((issue) => issue.message).join("; ")}`
  );
}
/** The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. */
export const SAM3_IMAGE_CONTRACT = {
  modelRef: decoded.contract.modelRef,
  display: { name: "SAM 3 Mask", vendor: "fal-ai" },
  node: "segmentImage",
  selectionPolicy: decoded.contract.selectionPolicy,
  operations: [decoded.contract],
} satisfies HostedModelContract;

export const SEGMENT_IMAGE_MODEL = SAM3_IMAGE_CONTRACT.modelRef;
export const SEGMENT_IMAGE_OPERATION = decoded.contract.operationId;
export const SEGMENT_IMAGE_SETTINGS = {
  applyMask: false,
  multipleMasks: false,
  maxMasks: 1,
  outputFormat: "png",
} as const;
