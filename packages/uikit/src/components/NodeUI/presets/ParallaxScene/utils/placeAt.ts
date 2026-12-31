import type {
  SceneMoment,
  ThingRecord,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** A moving thing's place at a moment. */
export function placeAt(
  record: Pick<ThingRecord, "start" | "end">,
  at: SceneMoment
): WorldPlace {
  return at === "start" ? record.start : record.end;
}
