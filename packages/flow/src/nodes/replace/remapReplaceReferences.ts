import { REPLACE_KIND } from "./constants";
import { readReplaceSetup } from "./readReplaceSetup";
/** A copied row follows its copied wire, or stays visibly unassigned if that wire was not copied. */
export function remapReplaceReferences(
  data: Record<string, unknown>,
  edgeIds: ReadonlyMap<string, string>
): Record<string, unknown> {
  if (data.kind !== REPLACE_KIND) {
    return data;
  }
  const setup = readReplaceSetup(data.setup);
  if (!setup) {
    return data;
  }
  return {
    ...data,
    setup: {
      ...setup,
      pairs: setup.pairs.map((pair) => ({
        ...pair,
        referenceId:
          pair.referenceId === null
            ? null
            : (edgeIds.get(pair.referenceId) ?? null),
      })),
    },
  };
}
