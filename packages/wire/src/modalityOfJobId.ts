import { isClientAudioJobId } from "./isClientAudioJobId";
import { isClientImageJobId } from "./isClientImageJobId";
import { isClientModelJobId } from "./isClientModelJobId";
import { isClientVideoJobId } from "./isClientVideoJobId";
import type { JobModality } from "./types";

/** The kind a client-minted id names by its prefix; `null` for any other id. */
export function modalityOfJobId(id: string): JobModality | null {
  if (isClientAudioJobId(id)) {
    return "audio";
  }
  if (isClientVideoJobId(id)) {
    return "video";
  }
  if (isClientImageJobId(id)) {
    return "image";
  }
  if (isClientModelJobId(id)) {
    return "model";
  }
  return null;
}
