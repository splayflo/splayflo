import { createLocalFlowStorage } from "@splayflo/flow";

/**
 * The canvases this browser kept before sync (sync spec §12, "Storage"):
 * the local kind over `localStorage` and the browser's history and media
 * databases, as every build before sync step 3 stored them. Muse's storage
 * is the synced kind; this reader is used only by the first sign-in
 * question, which moves these canvases into the account, and by the synced
 * kind's cleanup pass, which keeps every file they refer to (its `legacy`
 * option, §11). It has no media remote, so it uploads nothing.
 */
export const legacyStorage = createLocalFlowStorage({
  localStorage: window.localStorage,
  locks: navigator.locks ?? null,
  now: () => Date.now(),
});
