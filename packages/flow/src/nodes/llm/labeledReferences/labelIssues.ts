import {
  LABEL_DUPLICATE_PREFIX,
  LABEL_NEEDS_NAME,
  LABEL_TOO_LONG,
} from "./constants";
import type { FrameFit, LabeledReferencesConfig } from "./types";

/**
 * Why each labeled reference cannot be sent, by wire: a source with no name
 * of its own, two references that would carry the same label, or a name
 * that does not fit its picture's label (framed within `fit`). One message per wire, first found.
 */
export function labelIssues(
  rows: readonly {
    edgeId: string;
    name: string | undefined;
    picture: { width: number; height: number };
  }[],
  config: Pick<LabeledReferencesConfig, "fits" | "labelKey">,
  fit?: FrameFit
): ReadonlyMap<string, string> {
  const issues = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.name !== undefined) {
      const key = config.labelKey(row.name);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  for (const row of rows) {
    if (issues.has(row.edgeId)) {
      continue;
    }
    if (row.name === undefined) {
      issues.set(row.edgeId, LABEL_NEEDS_NAME);
      continue;
    }
    const key = config.labelKey(row.name);
    if ((counts.get(key) ?? 0) > 1) {
      issues.set(row.edgeId, `${LABEL_DUPLICATE_PREFIX}${key}`);
    } else if (!config.fits(row.name, row.picture, fit)) {
      issues.set(row.edgeId, LABEL_TOO_LONG);
    }
  }
  return issues;
}
