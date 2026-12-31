import { UPSCALE_MESSAGES } from "./constants";
import type { UpscaleStatus } from "./types";

/** The one line the card shows under its controls, by precedence. */
export function upscaleStatus(args: {
  wired: boolean;
  hasSource: boolean;
  sourceIsCollection: boolean;
  unavailable: string | null;
  ruleError: string | null;
  runError: string | null;
  changedSince: number | null;
}): UpscaleStatus | null {
  if (args.runError !== null) {
    return { tone: "danger", text: args.runError };
  }
  if (args.unavailable !== null) {
    return { tone: "danger", text: args.unavailable };
  }
  if (!args.wired) {
    return { tone: "muted", text: UPSCALE_MESSAGES.wireSource };
  }
  if (!args.hasSource) {
    return {
      tone: "muted",
      text: args.sourceIsCollection
        ? UPSCALE_MESSAGES.oneVideoPerWire
        : UPSCALE_MESSAGES.waitingForSource,
    };
  }
  if (args.ruleError !== null) {
    return { tone: "danger", text: args.ruleError };
  }
  if (args.changedSince !== null) {
    return {
      tone: "muted",
      text: `Changed since v${args.changedSince} — Render for a new version`,
    };
  }
  return null;
}
