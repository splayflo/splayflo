import { toMediaRef } from "@/assets/toMediaRef";
import type { ImageMediaRef } from "./types";

/** What a wire carries, as a scene sees it: one image, several at once (a Reduce picking many), or none yet. */
export function readImagePayload(payload: unknown): {
  image: ImageMediaRef | null;
  several: boolean;
} {
  if (Array.isArray(payload)) {
    if (payload.length > 1) {
      return { image: null, several: true };
    }
    return readImagePayload(payload[0]);
  }
  const ref = toMediaRef(payload);
  return { image: ref?.kind === "image" ? ref : null, several: false };
}
