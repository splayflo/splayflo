/**
 * How long a device waits after writing a claim before it reads the claim
 * back from the document and acts only if it is still its own (sync spec §9,
 * "Claims"): two devices claiming at once both write, the merge keeps one
 * value, and one device acts.
 */
export const SYNC_CLAIM_SETTLE_MS = 2000;
