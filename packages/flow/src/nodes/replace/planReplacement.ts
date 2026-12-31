import { REPLACE_ROLES } from "./constants";
import type { ReplaceInput, ReplacePlan, ReplaceSetup } from "./types";

/** Snapshot the exact enabled associations before any asynchronous asset work. */
export function planReplacement(
  setup: ReplaceSetup,
  inputs: readonly ReplaceInput[],
  maxImages?: number
): { ok: true; plan: ReplacePlan } | { ok: false; error: string } {
  const issue = inputs.find((input) => input.issue);
  if (issue?.issue) {
    return { ok: false, error: issue.issue };
  }
  const source = inputs.find(
    (input) => input.role === REPLACE_ROLES.source
  )?.image;
  if (!source) {
    return { ok: false, error: "Connect a source image." };
  }
  const pairs = setup.pairs.filter((pair) => pair.enabled);
  if (!pairs.length) {
    return { ok: false, error: "Add and enable a replacement." };
  }
  const references: ReplacePlan["references"] = [];
  const referenceIndices: (number | null)[] = [];
  const regions: ReplacePlan["regions"] = [];
  for (const pair of pairs) {
    const targets = pair.targetIds.flatMap((id) =>
      setup.regions.filter((region) => region.id === id)
    );
    if (!(targets.length && targets.length === pair.targetIds.length)) {
      return {
        ok: false,
        error: "Choose at least one area for each enabled replacement.",
      };
    }
    if (pair.textOnly) {
      if (!(pair.referenceId === null && pair.note.trim())) {
        return {
          ok: false,
          error: "Add instructions for each text-only replacement.",
        };
      }
      referenceIndices.push(null);
      regions.push(targets.map((target) => ({ ...target })));
      continue;
    }
    const reference = inputs.find(
      (input) =>
        input.edgeId === pair.referenceId &&
        input.role === REPLACE_ROLES.reference
    )?.image;
    if (!reference) {
      return {
        ok: false,
        error: "Choose a connected reference for each image replacement.",
      };
    }
    let index = references.findIndex(
      (image) => image.assetId === reference.assetId
    );
    if (index < 0) {
      index = references.length;
      references.push({ ...reference });
    }
    referenceIndices.push(index + 2);
    regions.push(targets.map((target) => ({ ...target })));
  }
  if (maxImages !== undefined && references.length + 1 > maxImages) {
    return {
      ok: false,
      error: `This model accepts at most ${maxImages - 1} distinct replacement references plus the source image.`,
    };
  }
  return {
    ok: true,
    plan: {
      source: { ...source },
      pairs: pairs.map((pair) => ({ ...pair, targetIds: [...pair.targetIds] })),
      regions,
      references,
      referenceIndices,
    },
  };
}
