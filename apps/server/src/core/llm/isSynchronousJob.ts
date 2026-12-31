import type { JobModality } from "@splayflo/wire";
import type { ProviderId } from "./provider";

const SYNCHRONOUS = {
  audio: {
    gateway: true,
    openrouter: true,
    fal: false,
    kie: false,
    mock: false,
    anthropic: true,
  },
  video: {
    gateway: true,
    mock: true,
    fal: false,
    kie: false,
    openrouter: false,
    anthropic: true,
  },
  image: {
    gateway: true,
    openrouter: true,
    fal: false,
    kie: false,
    mock: false,
    anthropic: true,
  },
  // fal queues a 3D model; mock answers one in a call; every other host
  // refuses at once, in the same call.
  model: {
    gateway: true,
    openrouter: true,
    fal: false,
    kie: true,
    mock: true,
    anthropic: true,
  },
} satisfies Record<JobModality, Record<ProviderId, boolean>>;

/**
 * True when the host's handler for this kind of job hands back bytes in one
 * call: there is no upstream job id to poll and nothing remote to cancel.
 *
 * Decided per host AND kind, never by host alone: OpenRouter queues video but
 * answers images in one call, and mock answers video in one call but queues
 * images. The store used to ask only the provider. A synchronous image then
 * published through the queued statement matches no row, gets `lost_claim`,
 * and stays `materializing`.
 *
 * Where the port object is in hand, prefer `port.kind === "synchronous"`; this
 * is for the sites that only have the row.
 */
export function isSynchronousJob(
  provider: ProviderId,
  modality: JobModality
): boolean {
  return SYNCHRONOUS[modality][provider];
}
