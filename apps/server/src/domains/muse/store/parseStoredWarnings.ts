import type { ImageWarning } from "@/core/llm/types";
import { isArray, isRecord, isString } from "@/types/typeguards";

/**
 * Reads `video_jobs.warnings`: the JSON array a synchronous image handler's
 * publish wrote. Anything else (no value, an empty array, text that is not
 * that array) is no warnings, and an entry without a feature name is dropped.
 */
export function parseStoredWarnings(
  value: string | null
): ImageWarning[] | undefined {
  if (value === null) {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return undefined;
  }
  if (!isArray(parsed)) {
    return undefined;
  }
  const warnings = parsed.flatMap((entry): ImageWarning[] =>
    isRecord(entry) && isString(entry.feature)
      ? [
          {
            feature: entry.feature,
            ...(isString(entry.details) ? { details: entry.details } : {}),
          },
        ]
      : []
  );
  return warnings.length === 0 ? undefined : warnings;
}
