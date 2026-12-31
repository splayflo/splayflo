import raw from "@splayflo/models/contracts/fixtures/filmCandidate.json";
import type { HostedModelContract } from "@splayflo/models/contracts/types";
import { validateOperationContract } from "@splayflo/models/contracts/validateOperationContract";

const decoded = validateOperationContract(raw);
if (!decoded.ok) {
  throw new Error(
    `Invalid FILM candidate: ${decoded.issues.map((issue) => issue.message).join("; ")}`
  );
}
/** The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. */
export const FILM_CONTRACT = {
  modelRef: decoded.contract.modelRef,
  display: { name: "FILM", vendor: "fal-ai" },
  selectionPolicy: decoded.contract.selectionPolicy,
  operations: [decoded.contract],
} satisfies HostedModelContract;
