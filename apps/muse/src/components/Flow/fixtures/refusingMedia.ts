import type { FlowStorage } from "@splayflo/flow";

/**
 * Media for a test that builds Muse's registry or a resolver but never reads
 * or stores a blob. Any use rejects, so a test that starts reading media fails
 * instead of reaching a real store.
 */
export const REFUSING_MEDIA = {
  get: (hash: string) =>
    Promise.reject(new Error(`This test reads no media (asked for ${hash})`)),
  put: () => Promise.reject(new Error("This test stores no media")),
  collectGarbage: async () => ({ ran: false, reason: "not-due" }),
  sendQueued: async () => ({ ran: false, reason: "no-remote" }),
} satisfies FlowStorage["media"];
