import { legacyStorage } from "@/flowStorage/legacyStorage";
import { museStorage } from "@/flowStorage/museStorage";
import { createMuseLegacy } from "./createMuseLegacy";

/**
 * This page's first sign-in question (sync spec §12): the canvases this
 * browser kept before sync (`legacyStorage`), moved into the person's
 * account (`museStorage`). Both loaders ask its `pending()` first; it is
 * Muse's only reader of the question's state, not to be confused with
 * `account.pending()`.
 */
export const museLegacy = createMuseLegacy({
  legacy: () => legacyStorage,
  storage: () => museStorage,
  locks: navigator.locks ?? null,
  now: () => Date.now(),
});
