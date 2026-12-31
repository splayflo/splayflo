import type {
  MotionKey,
  MotionTrack,
} from "@/components/NodeUI/presets/ProceduralMotion/timelineTypes";

/** A weighted harmonic mean preserves monotonicity on unevenly spaced keys. */
function tangent(
  prev: MotionKey | undefined,
  key: MotionKey,
  next: MotionKey | undefined
) {
  if (!(prev && next) || prev.curve === "hold" || key.curve === "hold") {
    return 0;
  }
  const before = key.time - prev.time;
  const after = next.time - key.time;
  const incoming = (key.value - prev.value) / before;
  const outgoing = (next.value - key.value) / after;
  if (incoming * outgoing <= 0) {
    return 0;
  }
  const weightIn = 2 * after + before;
  const weightOut = after + 2 * before;
  return (weightIn + weightOut) / (weightIn / incoming + weightOut / outgoing);
}

export function sampleMotionTrack(track: MotionTrack, time: number): number {
  const { keys } = track;
  const first = keys[0];
  const last = keys.at(-1);
  if (!(first && last)) {
    return track.value;
  }
  if (!Number.isFinite(time) || time <= first.time) {
    return first.value;
  }
  if (time >= last.time) {
    return last.value;
  }
  // Find the outgoing span. Earlier/later holds and exact key landings use the authored value.
  let leftIndex = 0;
  let rightIndex = keys.length - 1;
  while (rightIndex - leftIndex > 1) {
    const middle = Math.floor((leftIndex + rightIndex) / 2);
    if (keys[middle].time <= time) {
      leftIndex = middle;
    } else {
      rightIndex = middle;
    }
  }
  const left = keys[leftIndex];
  const right = keys[rightIndex];
  if (time === left.time || left.curve === "hold") {
    return left.value;
  }
  const span = right.time - left.time;
  const progress = (time - left.time) / span;
  const delta = right.value - left.value;
  if (left.curve === "linear") {
    return left.value + delta * progress;
  }
  if (left.curve === "legacy-cosine") {
    return left.value + delta * ((1 - Math.cos(Math.PI * progress)) / 2);
  }
  // Cubic Hermite interpolation. An isolated pair uses the original smoothstep.
  const incoming = tangent(keys[leftIndex - 1], left, right);
  const outgoing = tangent(left, right, keys[rightIndex + 1]);
  const rest = 1 - progress;
  return (
    left.value +
    delta * progress * progress * (3 - 2 * progress) +
    span * progress * rest * (rest * incoming - progress * outgoing)
  );
}
