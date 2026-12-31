import { APP_BY_PORT, APP_HOST_LABELS, APP_PARENT_DOMAINS } from "./constants";
import type { UsageApp } from "./types";

/**
 * Which app sent a generation. Browsers send `Origin` on every POST and PUT,
 * same-origin ones too, and every generation is one of those; a request
 * without it came from curl or a script.
 */
export function appFromOrigin(
  origin: string | null,
  standaloneOrigin?: string
): UsageApp {
  if (origin === null) {
    return "script";
  }
  if (origin === standaloneOrigin) {
    return "muse";
  }
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return "other";
  }
  const host = url.hostname;
  if (APP_PARENT_DOMAINS.some((parent) => host.endsWith(parent))) {
    const label = host.split(".")[0];
    const app = APP_HOST_LABELS.find((name) => name === label);
    if (app !== undefined) {
      return app;
    }
  }
  return APP_BY_PORT[url.port] ?? "other";
}
