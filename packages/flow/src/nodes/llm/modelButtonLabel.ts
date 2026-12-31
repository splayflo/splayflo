import {
  HOST_LABELS,
  type ModelSummary,
  parseModelRef,
} from "@splayflo/models";

/** Never guess a provider for old or unlisted choices. The saved ID stays intact. */
export function modelButtonLabel(
  ref: string,
  models: readonly ModelSummary[]
): string {
  const host = parseModelRef(ref)?.host;
  const row =
    host && models.find((entry) => entry.id === ref && entry.host === host);
  const name = row?.name.trim();
  return row && name && name !== ref
    ? `${HOST_LABELS[row.host]} · ${name}`
    : ref;
}
