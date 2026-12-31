import type { Edge } from "@xyflow/react";
import { LLM_KEYFRAME_TIME_KEY } from "@/nodes/llm/constants";
import { isRecord } from "@/utils/isRecord";

/**
 * Saves a keyframe time, a share of the clip from 0 to 1, on each wire named
 * in `times`, keeping its other data. Every other edge comes back as it was.
 */
export function applyKeyframeTimes(
  edges: readonly Edge[],
  times: ReadonlyMap<string, number>
): Edge[] {
  const itemTimes = new Map<string, Map<string, number>>();
  for (const [key, time] of times) {
    const separator = key.lastIndexOf(":pick:");
    if (separator < 0) {
      continue;
    }
    const edgeId = key.slice(0, separator);
    const items = itemTimes.get(edgeId) ?? new Map<string, number>();
    items.set(key.slice(separator + ":pick:".length), time);
    itemTimes.set(edgeId, items);
  }
  return edges.map((edge) => {
    const picks = itemTimes.get(edge.id);
    if (picks !== undefined) {
      const existing = edge.data?.llmSelectedKeyframeTimes;
      const saved = Object.fromEntries(
        Array.from(picks, ([key, time]) => [key, { version: 1, time }])
      );
      return {
        ...edge,
        data: {
          ...edge.data,
          llmSelectedKeyframeTimes: {
            ...(isRecord(existing) ? existing : {}),
            ...saved,
          },
        },
      };
    }
    const time = times.get(edge.id);
    return time === undefined
      ? edge
      : {
          ...edge,
          data: { ...edge.data, [LLM_KEYFRAME_TIME_KEY]: { version: 1, time } },
        };
  });
}
