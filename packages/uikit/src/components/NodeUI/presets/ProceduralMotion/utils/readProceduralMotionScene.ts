import { isRecord } from "@/components/Compositor/utils/isRecord";
import { PROCEDURAL_GENERATOR_PARAMETERS } from "@/components/NodeUI/presets/ProceduralMotion/constants";
import type { FoldedSurfacePose } from "@/components/NodeUI/presets/ProceduralMotion/FoldedSurface.types";
import type { InkFlowPose } from "@/components/NodeUI/presets/ProceduralMotion/InkFlow.types";
import { INK_FLOW_POSITION_SPAN } from "@/components/NodeUI/presets/ProceduralMotion/inkFlowConstants";
import type {
  ProceduralMotionGenerator,
  ProceduralMotionScene,
} from "@/components/NodeUI/presets/ProceduralMotion/ProceduralMotion.types";
import { readMotionTracks } from "./readMotionTracks";

function isGenerator(value: unknown): value is ProceduralMotionGenerator {
  return (
    typeof value === "string" &&
    Object.hasOwn(PROCEDURAL_GENERATOR_PARAMETERS, value)
  );
}

/** Validate durable editor data; never replace malformed fields with defaults. */
export function readProceduralMotionScene(
  value: unknown
): ProceduralMotionScene | null {
  if (
    !isRecord(value) ||
    (value.version !== 1 && value.version !== 2) ||
    !isGenerator(value.generator) ||
    (value.version === 1 &&
      value.generator !== "ink-flow" &&
      value.generator !== "folded-surface") ||
    typeof value.loop !== "boolean" ||
    !isRecord(value.ink) ||
    !isRecord(value.surface)
  ) {
    return null;
  }
  const number = (input: unknown, min: number, max: number) =>
    typeof input === "number" && Number.isFinite(input)
      ? Math.max(min, Math.min(max, input))
      : null;
  const pose = (input: unknown): FoldedSurfacePose | null => {
    if (!isRecord(input)) {
      return null;
    }
    const fold = number(input.fold, 0, 1),
      curl = number(input.curl, 0, 1),
      twist = number(input.twist, -1, 1),
      wave = number(input.wave, 0, 1),
      depth = number(input.depth, 0, 2),
      yaw = number(input.yaw, -60, 60),
      pitch = number(input.pitch, -60, 60),
      roll = number(input.roll, -180, 180),
      zoom = number(input.zoom, 0.5, 3),
      panX = number(input.panX, -1, 1),
      panY = number(input.panY, -1, 1);
    if (
      fold === null ||
      curl === null ||
      twist === null ||
      wave === null ||
      depth === null ||
      yaw === null ||
      pitch === null ||
      roll === null ||
      zoom === null ||
      panX === null ||
      panY === null
    ) {
      return null;
    }
    return {
      fold,
      curl,
      twist,
      wave,
      depth,
      yaw,
      pitch,
      roll,
      zoom,
      panX,
      panY,
    };
  };
  const inkPose = (input: unknown): InkFlowPose | null => {
    if (!isRecord(input)) {
      return null;
    }
    const swirl = number(input.swirl, 0, 1),
      scale = number(input.scale, 0.3, 3),
      stretch = number(input.stretch, 0, 1),
      filaments = number(input.filaments, 0, 1),
      cells = number(input.cells, 0, 1),
      relief = number(input.relief, 0, 1),
      position = number(input.position, 0, 1);
    if (
      swirl === null ||
      scale === null ||
      stretch === null ||
      filaments === null ||
      cells === null ||
      relief === null ||
      position === null
    ) {
      return null;
    }
    return { swirl, scale, stretch, filaments, cells, relief, position };
  };
  const duration = number(value.duration, 1, 30),
    seed = number(value.ink.seed, 0, 9999),
    stripes = number(value.surface.stripes, 16, 120),
    redBand = number(value.surface.redBand, 0, 1),
    start = pose(value.surface.start),
    end = pose(value.surface.end);
  if (
    duration === null ||
    seed === null ||
    stripes === null ||
    redBand === null ||
    !start ||
    !end
  ) {
    return null;
  }
  let inkStart: InkFlowPose | null, inkEnd: InkFlowPose | null;
  let inkPacing: ProceduralMotionScene["inkPacing"] = "linear";
  let surfacePacing: ProceduralMotionScene["surfacePacing"] = "smooth";
  if (value.version === 1) {
    inkPacing = value.loop ? "smooth" : "linear";
    const flow = number(value.ink.flow, 0, 1);
    if (flow === null) {
      return null;
    }
    inkStart = inkPose({ ...value.ink, position: 0 });
    inkEnd = inkPose({
      ...value.ink,
      position: (duration * flow) / INK_FLOW_POSITION_SPAN,
    });
  } else {
    if (
      (value.inkPacing !== "linear" && value.inkPacing !== "smooth") ||
      (value.surfacePacing !== "linear" && value.surfacePacing !== "smooth")
    ) {
      return null;
    }
    inkPacing = value.inkPacing;
    surfacePacing = value.surfacePacing;
    inkStart = inkPose(value.ink.start);
    inkEnd = inkPose(value.ink.end);
  }
  if (!(inkStart && inkEnd)) {
    return null;
  }
  const tracks =
    value.version === 2 && value.tracks !== undefined
      ? readMotionTracks(value.tracks)
      : undefined;
  if (tracks === null) {
    return null;
  }
  let framing: ProceduralMotionScene["framing"];
  if (value.version === 2 && value.framing !== undefined) {
    const frame = value.framing;
    if (
      !isRecord(frame) ||
      (frame.source !== "native" && frame.source !== "wide")
    ) {
      return null;
    }
    const cropX = number(frame.cropX, 0, 1);
    if (cropX === null) {
      return null;
    }
    framing = { source: frame.source, cropX };
  }
  let soundtrack: ProceduralMotionScene["soundtrack"];
  if (value.version === 2 && value.soundtrack !== undefined) {
    const media = value.soundtrack;
    if (
      !isRecord(media) ||
      typeof media.assetId !== "string" ||
      !media.assetId.trim() ||
      typeof media.name !== "string" ||
      !media.name.trim()
    ) {
      return null;
    }
    const sourceStart =
      media.sourceStart === undefined
        ? 0
        : number(media.sourceStart, 0, Number.MAX_SAFE_INTEGER);
    if (sourceStart === null) {
      return null;
    }
    soundtrack = {
      assetId: media.assetId,
      name: media.name,
      ...(sourceStart > 0 && { sourceStart }),
    };
  }
  return {
    version: 2,
    generator: value.generator,
    duration,
    loop: value.loop,
    ink: { seed: Math.round(seed), start: inkStart, end: inkEnd },
    inkPacing,
    surfacePacing,
    surface: { start, end, stripes: Math.round(stripes), redBand },
    ...(tracks && { tracks }),
    ...(framing && { framing }),
    ...(soundtrack && { soundtrack }),
  };
}
