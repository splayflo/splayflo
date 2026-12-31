import raw from "@splayflo/models/contracts/fixtures/marigoldCandidate.json";
import type { HostedModelContract } from "@splayflo/models/contracts/types";
import { validateOperationContract } from "@splayflo/models/contracts/validateOperationContract";

const decoded = validateOperationContract(raw);
if (!decoded.ok) {
  throw new Error(
    `Invalid Marigold candidate: ${decoded.issues.map((issue) => issue.message).join("; ")}`
  );
}
/** The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. */
export const MARIGOLD_CONTRACT = {
  modelRef: decoded.contract.modelRef,
  display: { name: "Marigold V2", vendor: "fal-ai" },
  selectionPolicy: decoded.contract.selectionPolicy,
  operations: [decoded.contract],
} satisfies HostedModelContract;
