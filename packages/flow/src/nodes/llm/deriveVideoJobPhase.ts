import type {
  VideoJobLocalStage,
  VideoJobPhase,
  VideoJobStatus,
} from "./types";

export type PhaseInputs = {
  serverStatus: VideoJobStatus | null;
  localStage: VideoJobLocalStage | null;
  hasMedia: boolean;
  error: string | null;
  blocked: boolean;
  jobMissing: boolean;
};

export function deriveVideoJobPhase(inputs: PhaseInputs): VideoJobPhase {
  if (inputs.jobMissing) {
    return "missing";
  }
  if (inputs.error) {
    return "failed";
  }
  if (inputs.blocked) {
    return "blocked";
  }
  if (inputs.serverStatus === "cancelled") {
    return "cancelled";
  }
  if (inputs.serverStatus === "queued" || inputs.serverStatus === "running") {
    return inputs.serverStatus;
  }
  if (inputs.serverStatus === "ready" && inputs.localStage) {
    return inputs.localStage;
  }
  if (inputs.hasMedia) {
    return "succeeded";
  }
  return "idle";
}
