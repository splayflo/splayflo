import { persistentAtom } from "@nanostores/persistent";

/** Local experiment, off by default; never saved with or synced as graph data. */
export const socketZonesStore = persistentAtom<"on" | "off">(
  "muse-socket-zones",
  "off"
);
