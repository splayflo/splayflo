import { createReloadWhenOnline } from "@/utils/createReloadWhenOnline";

/**
 * This page's reload for what other tabs and the storage ask of it (another
 * tab's `signed-out`, a sign-out's end or cancel, the person's database
 * deleted under it): at once while the browser is online, else at its next
 * `online` event, so a tab parked while offline never lands on the browser's
 * offline page (sync spec §12). Reads `window` only when called.
 */
export const reloadWhenOnline = createReloadWhenOnline(() => window);
