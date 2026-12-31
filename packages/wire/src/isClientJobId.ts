import { isClientAudioJobId } from "./isClientAudioJobId";
import { isClientImageJobId } from "./isClientImageJobId";
import { isClientModelJobId } from "./isClientModelJobId";
import { isClientVideoJobId } from "./isClientVideoJobId";

/**
 * True for any id this client minted, video, image or model. Every check that means
 * "the client minted this" uses it: a cancel before submit writes a tombstone,
 * a status check never tries legacy adoption, and the cleanup keeps a
 * tombstone. Adoption only ever sees ids for which this returns false.
 */
export function isClientJobId(id: string): boolean {
  return (
    isClientAudioJobId(id) ||
    isClientVideoJobId(id) ||
    isClientImageJobId(id) ||
    isClientModelJobId(id)
  );
}
