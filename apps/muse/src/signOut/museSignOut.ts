import { museStorage } from "@/flowStorage/museStorage";
import { museOfflineAdmission, museSession } from "@/session/museSession";
import { createMuseSignOut } from "./createMuseSignOut";

/**
 * This page's sign-outs (sync spec §12), over the page's storage and
 * session, read only when called: the orb's Sign out, the screens without an
 * orb, the gate's "Signing out…" and the "This browser was last used by …"
 * screen share it.
 */
export const museSignOut = createMuseSignOut({
  storage: () => museStorage,
  session: () => museSession,
  admission: () => museOfflineAdmission,
});
