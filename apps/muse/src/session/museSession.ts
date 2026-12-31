import { API_BASE } from "@/components/Flow/apiBase";
import { museStorage } from "@/flowStorage/museStorage";
import { createOfflineAdmission } from "@/offline/createOfflineAdmission";
import { createSession } from "./createSession";
import { reloadWhenOnline } from "./reloadWhenOnline";

export const museOfflineAdmission = createOfflineAdmission({
  indexedDB: globalThis.indexedDB ?? null,
  locks: navigator.locks ?? null,
  storage: {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
    removeItem: (key) => window.localStorage.removeItem(key),
  },
});

/**
 * This tab's session, shared by the gate, the request adapters and the canvas
 * route. Leaving the page waits on the app's storage (`idle`), read only when
 * called: `museStorage` imports this module for its media remote, and
 * whichever of the two loads first must not read the other. Another tab's
 * sign-out reloads it once the browser is online (`reloadWhenOnline`).
 */
export const museSession = createSession({
  admission: museOfflineAdmission,
  localAuth: import.meta.env.PUBLIC_MUSE_LOCAL_AUTH === "1",
  allowLocalReader:
    import.meta.env.PROD === true && API_BASE === "" && window.isSecureContext,
  idle: () => museStorage.idle(),
  reloadOnSignedOut: reloadWhenOnline,
});
