import { PINNED_MODEL_IDS } from "../constants";
import type { ModelSortKey, ModelSummary } from "../types";

/**
 * Name and date only. Price has no common unit across hosts (per token, per
 * image, per megapixel, per second, per 1000 tokens), so no price order is
 * truthful, and fal rows publish no context length.
 *
 * Pinned rows lead each selection group. Ties break by id so the list is stable
 * across renders.
 */
const COMPARATORS: Readonly<
  Record<ModelSortKey, (a: ModelSummary, b: ModelSummary) => number>
> = {
  newest: (a, b) => b.createdAt - a.createdAt,
  "name-a-z": (a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  "name-z-a": (a, b) =>
    b.name.localeCompare(a.name, undefined, { sensitivity: "base" }),
};

export function sortModels(
  models: readonly ModelSummary[],
  key: ModelSortKey,
  disabled?: ReadonlySet<string>
): ModelSummary[] {
  const compare = COMPARATORS[key];
  const pinRank = (model: ModelSummary) => {
    const rank = PINNED_MODEL_IDS.indexOf(model.id);
    return rank === -1 ? PINNED_MODEL_IDS.length : rank;
  };
  return [...models].sort(
    (left, right) =>
      Number(disabled?.has(left.id) ?? false) -
        Number(disabled?.has(right.id) ?? false) ||
      pinRank(left) - pinRank(right) ||
      compare(left, right) ||
      left.id.localeCompare(right.id)
  );
}
