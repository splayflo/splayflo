import type { Warning } from "ai";
import type { ImageWarning } from "@/core/llm/types";

/**
 * The gateway drops an unsupported parameter and reports it rather than failing
 * the request. A dropped parameter must be visible: not a silent no-op, not a
 * run failure.
 */
export function toImageWarnings(
  warnings: readonly Warning[]
): readonly ImageWarning[] {
  return warnings.map((warning) =>
    warning.type === "other"
      ? { feature: "other", details: warning.message }
      : {
          feature: warning.feature,
          ...(warning.details === undefined
            ? {}
            : { details: warning.details }),
        }
  );
}
