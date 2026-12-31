import { EDIT_SAMPLE_RATE } from "./prepareEditAudio";
import type { TimelineClip, TimelineEdit, TimelineLane } from "./types";

/** Pure, frame-based edits. A pointer preview always starts from the same
 * snapshot, so many pointer moves still produce one undoable command. */
export function applyTimelineEdit(
  lanes: readonly TimelineLane[],
  edit: TimelineEdit,
  ripple: boolean
): readonly TimelineLane[] {
  const replace = (index: number, lane: TimelineLane) =>
    lanes.map((item, i) => (index === i ? lane : item));
  if (edit.type === "addTrack") {
    return lanes.some((track) => track.id === edit.newId)
      ? lanes
      : [...lanes, { id: edit.newId, hidden: false, muted: false, clips: [] }];
  }
  if (edit.type === "removeTrack") {
    return lanes.length > 1 && lanes[edit.index]?.clips.length === 0
      ? lanes.filter((_, i) => i !== edit.index)
      : lanes;
  }
  if (edit.type === "hideTrack" || edit.type === "muteTrack") {
    const lane = lanes[edit.index];
    const key = edit.type === "hideTrack" ? "hidden" : "muted";
    return lane ? replace(edit.index, { ...lane, [key]: !lane[key] }) : lanes;
  }
  const clamp = (n: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, n));
  const shift = (clips: readonly TimelineClip[], delta: number) =>
    delta
      ? clips.map((clip) => ({ ...clip, start: clip.start + delta }))
      : clips;
  const end = (clip: TimelineClip) => clip.start + clip.length;
  const insert = (clips: readonly TimelineClip[], item: TimelineClip) => {
    const desired = Math.max(0, Math.round(item.start));
    // With ripple off, moving never changes another clip. Pick the closest
    // gap that fits, including the empty space beyond the last clip.
    if (!ripple) {
      let left = 0,
        best = Number.POSITIVE_INFINITY;
      for (const next of clips) {
        if (next.start - left >= item.length) {
          const fit = clamp(desired, left, next.start - item.length);
          if (Math.abs(fit - desired) < Math.abs(best - desired)) {
            best = fit;
          }
        }
        left = end(next);
      }
      const tail = Math.max(left, desired);
      const start =
        Math.abs(tail - desired) < Math.abs(best - desired) ? tail : best;
      return [...clips, { ...item, start }].sort((a, b) => a.start - b.start);
    }
    // A drop over another clip inserts at its nearer cut. Only push the
    // following clips by the space the new clip actually needs.
    const at = clips.findIndex(
      (clip) => desired < clip.start + clip.length / 2
    );
    const index = at < 0 ? clips.length : at;
    const before = index > 0 ? end(clips[index - 1]) : 0;
    const after = clips[index]?.start ?? Number.POSITIVE_INFINITY;
    const start = clamp(desired, before, after);
    return [
      ...clips.slice(0, index),
      { ...item, start },
      ...shift(clips.slice(index), Math.max(0, start + item.length - after)),
    ];
  };
  if (edit.type === "insert") {
    const lane = lanes[edit.index];
    if (
      !(
        lane &&
        Number.isSafeInteger(edit.clip.start) &&
        Number.isSafeInteger(edit.clip.length)
      ) ||
      edit.clip.length < 1 ||
      lanes.some((track) =>
        track.clips.some((item) => item.id === edit.clip.id)
      )
    ) {
      return lanes;
    }
    return replace(edit.index, {
      ...lane,
      clips: insert(lane.clips, edit.clip),
    });
  }
  if (!("id" in edit)) {
    return lanes;
  }
  const index = lanes.findIndex((lane) =>
    lane.clips.some((item) => item.id === edit.id)
  );
  const lane = lanes[index];
  if (!lane) {
    return lanes;
  }
  const position = lane.clips.findIndex((item) => item.id === edit.id);
  const clip = lane.clips[position];
  const left = lane.clips.slice(0, position);
  const right = lane.clips.slice(position + 1);
  const finish = end(clip);
  const next = right[0]?.start ?? Number.POSITIVE_INFINITY;
  const resize = (item: TimelineClip) => {
    const delta = ripple ? item.length - clip.length : 0;
    const adjusted =
      "media" in item
        ? {
            ...item,
            fadeIn: Math.min(item.fadeIn, item.length),
            fadeOut: Math.min(item.fadeOut, item.length),
          }
        : item;
    return replace(index, {
      ...lane,
      clips: [...left, adjusted, ...shift(right, delta)],
    });
  };
  switch (edit.type) {
    case "position":
      if (
        !(
          "edgeId" in clip &&
          Number.isFinite(edit.x) &&
          Number.isFinite(edit.y)
        )
      ) {
        return lanes;
      }
      return resize({
        ...clip,
        x: clamp(edit.x, 0, 1),
        y: clamp(edit.y, 0, 1),
      });
    case "mute":
      return resize({ ...clip, muted: !clip.muted });
    case "set": {
      const { property, value } = edit;
      if (!Number.isFinite(value)) {
        return lanes;
      }
      if (property === "volume") {
        return resize({ ...clip, volume: clamp(value, 0, 2) });
      }
      if (property === "fadeIn" || property === "fadeOut") {
        if (!("media" in clip)) {
          return lanes;
        }
        const ramp = property === "fadeIn" ? "fadeInRamp" : "fadeOutRamp";
        return resize({
          ...clip,
          [property]: clamp(value, 0, clip.length),
          [ramp]: undefined,
        });
      }
      return "edgeId" in clip
        ? resize({
            ...clip,
            [property]: clamp(value, property === "scale" ? 0.1 : 0, 1),
          })
        : lanes;
    }
    case "speed": {
      if (!("edgeId" in clip && Number.isFinite(edit.speed))) {
        return lanes;
      }
      const speed = clamp(edit.speed, 0.25, 4);
      // The final output frame may cover only part of a speed step. Keep
      // that exact source endpoint through further speed changes and splits.
      const span = Math.min(
        clip.length * clip.speed - (clip.tailTrim ?? 0),
        clip.available - clip.offset
      );
      const length = Math.max(1, Math.ceil(span / speed - 1e-9));
      const tailTrim = Math.max(0, length * speed - span);
      if (!ripple && clip.start + length > next) {
        return lanes;
      }
      return resize({
        ...clip,
        speed,
        length,
        tailTrim: tailTrim || undefined,
      });
    }
    case "trim": {
      const frame = Math.round(edit.frame);
      if (!Number.isFinite(frame)) {
        return lanes;
      }
      if (edit.edge === "start") {
        const neighbor = left.at(-1);
        const limit = ripple
          ? Number.NEGATIVE_INFINITY
          : (neighbor ? end(neighbor) : 0) - clip.start;
        const delta = clamp(
          frame - clip.start,
          Math.max(limit, -Math.floor(clip.offset / clip.speed + 1e-9)),
          clip.length - 1
        );
        if (!delta) {
          return lanes;
        }
        return resize({
          ...clip,
          start: ripple ? clip.start : clip.start + delta,
          offset: Math.max(0, clip.offset + delta * clip.speed),
          length: clip.length - delta,
        });
      }
      const available = Math.max(
        1,
        Math.ceil((clip.available - clip.offset) / clip.speed - 1e-9)
      );
      const length = clamp(
        frame - clip.start,
        1,
        Math.min(
          available,
          ripple ? Number.POSITIVE_INFINITY : next - clip.start
        )
      );
      if (length === clip.length) {
        return lanes;
      }
      if ("edgeId" in clip) {
        const tailTrim = Math.max(
          0,
          clip.offset + length * clip.speed - clip.available
        );
        return resize({ ...clip, length, tailTrim: tailTrim || undefined });
      }
      return resize({ ...clip, length });
    }
    case "split": {
      const frame = Math.round(edit.frame);
      if (
        !Number.isFinite(frame) ||
        frame <= clip.start ||
        frame >= finish ||
        lanes.some((track) =>
          track.clips.some((item) => item.id === edit.newId)
        )
      ) {
        return lanes;
      }
      const cut = frame - clip.start;
      const first = { ...clip, length: cut };
      if ("edgeId" in first && first.tailTrim) {
        first.tailTrim = undefined;
      }
      const second = {
        ...clip,
        id: edit.newId,
        start: frame,
        length: clip.length - cut,
        offset: clip.offset + cut * clip.speed,
      };
      if ("media" in first && "media" in second) {
        const { fps } = edit;
        const at = (tick: number) =>
          Math.round((tick * EDIT_SAMPLE_RATE) / fps);
        const leftSamples = at(frame) - at(clip.start);
        // A cut on a fractional frame rate must start at the very next
        // sample, even when rounding the two durations independently differs.
        second.offset =
          ((at(clip.offset) + leftSamples) * fps) / EDIT_SAMPLE_RATE;
        const fades: ("fadeIn" | "fadeOut")[] = ["fadeIn", "fadeOut"];
        for (const edge of fades) {
          const attack = edge === "fadeIn";
          const key = attack ? "fadeInRamp" : "fadeOutRamp";
          const near = attack ? first : second;
          const far = attack ? second : first;
          const ramp = near[key] ?? {
            elapsedSeconds: 0,
            durationSeconds: near[edge] / fps,
          };
          const elapsed =
            Math.round(ramp.elapsedSeconds * EDIT_SAMPLE_RATE) +
            (attack ? leftSamples : at(finish) - at(frame));
          const remaining =
            Math.round(ramp.durationSeconds * EDIT_SAMPLE_RATE) - elapsed;
          near[edge] = Math.min(near[edge], near.length);
          far[edge] = 0;
          if (far[key]) {
            far[key] = undefined;
          }
          if (remaining > 0) {
            near[key] = ramp;
            far[edge] = Math.min(
              far.length,
              (remaining * fps) / EDIT_SAMPLE_RATE
            );
            far[key] = { ...ramp, elapsedSeconds: elapsed / EDIT_SAMPLE_RATE };
          }
        }
      }
      return replace(index, {
        ...lane,
        clips: [...left, first, second, ...right],
      });
    }
    case "delete":
      return replace(index, {
        ...lane,
        clips: [...left, ...shift(right, ripple ? -clip.length : 0)],
      });
    case "move": {
      if (!(lanes[edit.index] && Number.isFinite(edit.start))) {
        return lanes;
      }
      const same = index === edit.index;
      const removed = [...left, ...shift(right, ripple ? -clip.length : 0)];
      const target = insert(same ? removed : lanes[edit.index].clips, {
        ...clip,
        start: edit.start,
      });
      if (
        same &&
        target.find((item) => item.id === clip.id)?.start === clip.start
      ) {
        return lanes;
      }
      return lanes.map((track, i) => {
        if (i === edit.index) {
          return { ...track, clips: target };
        }
        if (i === index) {
          return { ...track, clips: removed };
        }
        return track;
      });
    }
    default:
      return lanes;
  }
}
