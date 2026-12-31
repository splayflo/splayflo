import { isSunoAudioEndpoint } from "@/core/llm/adapters/kie/sunoAudioOrigins";
import type { SunoAudioTakes } from "@/core/llm/video/sunoAudioTakes";
import { createMockAudioWav } from "./createMockAudioWav";

const TAKES = [
  {
    position: 1,
    title: "Mock Suno Audio",
    trackId: "mock-take-1",
    status: "available",
    source: "mock-suno-audio:1",
  },
  {
    position: 2,
    title: "Mock Suno Audio",
    trackId: "mock-take-2",
    status: "available",
    source: "mock-suno-audio:2",
  },
] satisfies Extract<
  Awaited<ReturnType<SunoAudioTakes["list"]>>,
  { ok: true }
>["takes"];

export const mockSunoAudioTakes: SunoAudioTakes = {
  async list(taskId, signal, output, endpointId) {
    if (signal.aborted) {
      return {
        ok: false,
        code: "retryable",
        error: "Mock Suno audio lookup was interrupted",
      };
    }
    return taskId.startsWith("mock-suno-audio:") &&
      output?.decoder.id === "kie-suno-tracks" &&
      isSunoAudioEndpoint(endpointId)
      ? { ok: true, taskId, takes: TAKES }
      : {
          ok: false,
          code: "failed",
          error: "Invalid saved mock Suno audio task",
        };
  },
  async download(take, signal, endpointId, maxBytes, chargeBytes) {
    if (signal.aborted) {
      return {
        ok: false,
        code: "retryable",
        error: "Mock Suno audio download was interrupted",
      };
    }
    const index = TAKES.findIndex(
      ({ source, trackId }) =>
        source === take.source && trackId === take.trackId
    );
    if (index < 0 || !isSunoAudioEndpoint(endpointId)) {
      return {
        ok: false,
        code: "failed",
        error: "Invalid mock Suno audio take",
      };
    }
    const bytes = createMockAudioWav(index === 0 ? 330 : 660);
    return (maxBytes !== undefined && bytes.byteLength > maxBytes) ||
      chargeBytes?.(bytes.byteLength) === false
      ? {
          ok: false,
          code: "failed",
          error: "The mock audio exceeds the server's media size limit",
          diagnostic: "suno_take_too_large",
        }
      : {
          ok: true,
          stream: new Blob([bytes]).stream(),
          mediaType: "audio/wav",
          contentLength: bytes.byteLength,
        };
  },
};
