import { GENERATION_MAX_SEQUENCE_CHILDREN } from "@splayflo/wire";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type { PersistedOperationSubmit } from "@/nodes/llm/inputRouting/types";
import type { MediaSequenceChild } from "@/nodes/sequences/types";
import type {
  GeneratorSequence,
  GeneratorSequenceRow,
} from "./readGeneratorSequence";
import { sequenceRowHistory } from "./sequenceRowHistory";

export type SequenceRowAction =
  | { key: string; recipe: "current" }
  | { recipe: "missing" };
type ChildResult =
  | { ok: true; child: MediaSequenceChild }
  | { ok: false; error: string };

function recipeForComparison(input: PersistedOperationSubmit) {
  return {
    ...input.manifest,
    settings: input.manifest.settings.filter(
      (setting) => !(setting.key === "seed" && setting.origin === "generated")
    ),
    assets: input.assets.map(({ ref, fileIndex }) => ({
      assetId: ref.assetId,
      fileIndex,
    })),
  };
}

/** Resolve every request before a batch can be admitted, so an invalid later row bills nothing. */
type SequenceArgs = {
  sequence: GeneratorSequence;
  action?: SequenceRowAction;
  runCount: number;
  history: FlowLlmHistoryRecord | null;
};
type SequenceResult =
  | { ok: true; children: MediaSequenceChild[] }
  | { ok: false; error: string };
export async function prepareSequenceChildren(
  args: SequenceArgs & {
    resolve: (row: GeneratorSequenceRow) => Promise<ChildResult>;
  }
): Promise<SequenceResult> {
  const planner = planSequenceChildren(args);
  let step = planner.next();
  while (!step.done) {
    step = planner.next(await args.resolve(step.value));
  }
  return step.value;
}
/** Browser preparation may render pixels asynchronously. A server with already
 * resolved assets uses the same planner synchronously inside its graph read. */
export function* planSequenceChildren(
  args: SequenceArgs
): Generator<GeneratorSequenceRow, SequenceResult, ChildResult> {
  if (args.sequence.error) {
    return { ok: false, error: args.sequence.error };
  }
  const action = args.action;
  const rows =
    action && "key" in action
      ? args.sequence.rows.filter((row) => row.key === action.key)
      : args.sequence.rows;
  if (!rows.length) {
    return { ok: false, error: "This sequence row is no longer connected." };
  }
  const requestedCount = action && "key" in action ? 1 : args.runCount;
  const sharedLastTake =
    !action && args.sequence.kind === "pair"
      ? rows.reduce(
          (highest, row) =>
            Math.max(highest, sequenceRowHistory(args.history, row).lastTake),
          0
        )
      : 0;
  const children: MediaSequenceChild[] = [];
  for (const row of rows) {
    const { lastTake } = sequenceRowHistory(args.history, row);
    const result = yield row;
    if (!result.ok) {
      return { ok: false, error: `${row.label}: ${result.error}` };
    }
    const child = result.child;
    let count = requestedCount;
    const occupied = new Set<number>();
    if (action?.recipe === "missing") {
      const expectedRecipe = recipeForComparison(child.input);
      let matches = 0;
      for (const version of args.history?.versions ?? []) {
        const tag = version.gen.sequence;
        if (!version.media || tag?.kind !== row.kind || tag.key !== row.key) {
          continue;
        }
        if (tag.take !== undefined) {
          occupied.add(tag.take);
        }
        const saved = version.gen.request;
        if (
          saved &&
          deepValueEqual(recipeForComparison(saved), expectedRecipe)
        ) {
          matches++;
        }
      }
      count = Math.max(0, requestedCount - matches);
    }
    if (children.length + count > GENERATION_MAX_SEQUENCE_CHILDREN) {
      return {
        ok: false,
        error: `Run up to ${GENERATION_MAX_SEQUENCE_CHILDREN} images or clips at once. Reduce the count or run a single row.`,
      };
    }
    // A complete video batch gets one common take number for all pairs. A
    // partial retry fills holes so surviving clips still assemble in that cut.
    let take =
      action?.recipe === "missing" ? 0 : Math.max(sharedLastTake, lastTake);
    for (let i = 0; i < count; i++) {
      do {
        take++;
      } while (occupied.has(take));
      children.push({
        ...child,
        gen: {
          ...child.gen,
          request: child.input,
          ...(child.originals ? { inputMedia: child.originals } : {}),
          sequence: {
            kind: row.kind,
            key: row.key,
            label: row.label,
            order: row.order,
            take,
          },
        },
      });
    }
  }
  return { ok: true, children };
}
