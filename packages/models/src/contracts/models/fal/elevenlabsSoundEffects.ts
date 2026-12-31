import raw from "@splayflo/models/contracts/fixtures/elevenlabsSoundEffectsCandidate.json";
import type { HostedModelContract } from "@splayflo/models/contracts/types";
import { validateOperationContract } from "@splayflo/models/contracts/validateOperationContract";

const decoded = validateOperationContract(raw);
if (!decoded.ok) {
  throw new Error(
    `Invalid ElevenLabs Sound Effects V3 candidate: ${decoded.issues.map((issue) => issue.message).join("; ")}`
  );
}
/** The candidate record; `REVIEWED_CONTRACTS` grants an approved copy. */
export const ELEVENLABS_SOUND_EFFECTS_CONTRACT = {
  modelRef: decoded.contract.modelRef,
  display: { name: "ElevenLabs Sound Effects V3", vendor: "elevenlabs" },
  selectionPolicy: decoded.contract.selectionPolicy,
  operations: [decoded.contract],
} satisfies HostedModelContract;
