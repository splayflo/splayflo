import type {
  SceneMoment,
  ThingRecord,
  WorldPlace,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** A moving thing's record with one moment's place replaced; its size and the other place stay. */
export function withPlace(
  record: ThingRecord,
  at: SceneMoment,
  place: WorldPlace
): ThingRecord {
  return at === "start"
    ? { ...record, start: place }
    : { ...record, end: place };
}
