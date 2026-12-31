import { isRecord } from "@/utils/isRecord";

/** A copied selection can follow the copied producer while keeping its socket IDs. */
export function remapSelectSource(
  data: Record<string, unknown>,
  nodeIds: ReadonlyMap<string, string>
): Record<string, unknown> {
  if (data.kind !== "select" || !Array.isArray(data.picks)) {
    return data;
  }
  return {
    ...data,
    picks: data.picks.map((pick: unknown) => {
      if (!isRecord(pick) || typeof pick.sourceNodeId !== "string") {
        return pick;
      }
      const copied = nodeIds.get(pick.sourceNodeId);
      return copied === undefined ? pick : { ...pick, sourceNodeId: copied };
    }),
  };
}
