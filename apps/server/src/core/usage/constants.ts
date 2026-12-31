import type { UsageApp } from "./types";

/** First labels of a host under `APP_PARENT_DOMAINS` that name an app. */
export const APP_HOST_LABELS = ["muse"] as const satisfies readonly UsageApp[];

/** Host suffixes for the default Muse URLs. Custom origins match separately. */
export const APP_PARENT_DOMAINS = [".splayflo.ai", ".localhost"] as const;

/** Muse development, preview and local proxy ports. */
export const APP_BY_PORT: Readonly<Partial<Record<string, UsageApp>>> = {
  "4323": "muse",
  "5323": "muse",
  "8443": "muse",
};
