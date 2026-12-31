import { fingerprintText } from "@/utils/fingerprintText";

/** What a cache depends on: the model, its operation and the system text. Settings are left out: on Opus 5.5 a request at another effort read the whole cache (probe 2026-10-18), against the docs read 2026-10-16. */
export function chatCacheKey(args: {
  modelRef: string;
  operationId: string;
  system: string;
}): string {
  return fingerprintText(
    JSON.stringify([args.modelRef, args.operationId, args.system])
  );
}
