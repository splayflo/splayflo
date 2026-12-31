import type { RemoteVideoPort } from "@/core/llm/video/types";
import { createMockAudioWav } from "./createMockAudioWav";
import { mockSunoAudioTakes } from "./mockSunoAudioTakes";
/** Stateless durable mock: every accepted job ID can be resumed after reload. */
export const mockAudioPort: RemoteVideoPort = {
  kind: "remote",
  audioTakes: mockSunoAudioTakes,
  async submit(input, signal) {
    return input.kind === "contract" &&
      input.accepted.contract.output.datatype === "audio" &&
      !signal.aborted
      ? {
          ok: true,
          upstreamJobId: `${input.accepted.encoded.kind === "kie-suno-audio-json" ? "mock-suno-audio" : "mock-audio"}:${crypto.randomUUID()}`,
        }
      : {
          ok: false,
          certainty: "rejected",
          error: "Audio requires an admitted contract",
        };
  },
  async status() {
    return { ok: true, status: "ready" };
  },
  async result(taskId) {
    if (taskId.startsWith("mock-suno-audio:")) {
      return {
        ok: false,
        code: "failed",
        error: "Suno audio requires an ordered take set",
      };
    }
    return {
      ok: true,
      stream: new Blob([createMockAudioWav()]).stream(),
      mediaType: "audio/wav",
    };
  },
  async cancel() {
    return { accepted: true };
  },
};
