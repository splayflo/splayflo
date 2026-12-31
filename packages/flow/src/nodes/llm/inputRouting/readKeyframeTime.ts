import { LLM_KEYFRAME_TIME_KEY } from "@/nodes/llm/constants";
import { isRecord } from "@/utils/isRecord";

/**
 * A picture wire's saved keyframe time, a share of the clip from 0 to 1, or
 * undefined when the wire has none (it then gets a worked-out time, see
 * `workOutKeyframeTimes`).
 */
export function readKeyframeTime(
  data: unknown,
  itemId?: string
): number | undefined {
  if (!isRecord(data)) {
    return undefined;
  }
  const times = data.llmSelectedKeyframeTimes;
  const saved =
    itemId === undefined
      ? data[LLM_KEYFRAME_TIME_KEY]
      : isRecord(times)
        ? times[encodeURIComponent(itemId)]
        : undefined;
  if (
    isRecord(saved) &&
    saved.version === 1 &&
    typeof saved.time === "number" &&
    Number.isFinite(saved.time) &&
    saved.time >= 0 &&
    saved.time <= 1
  ) {
    return saved.time;
  }
  return undefined;
}
