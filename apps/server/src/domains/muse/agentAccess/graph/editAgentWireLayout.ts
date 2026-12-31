import * as Y from "@splayflo/sync/document";
import { isRecord } from "@/types/typeguards";
import { wiresOf } from "./graphState";
export type WirePoint = { x: number; y: number };
export function validWireBands(
  value: unknown
): value is { id: string; x: number; y: number; offset: number }[] {
  if (!Array.isArray(value) || value.length > 256) {
    return false;
  }
  const seen = new Set<string>();
  for (const band of value) {
    if (
      !isRecord(band) ||
      typeof band.id !== "string" ||
      !band.id ||
      band.id.length > 512 ||
      seen.has(band.id) ||
      ![band.x, band.y, band.offset].every(
        (n) => typeof n === "number" && Number.isFinite(n)
      )
    ) {
      return false;
    }
    seen.add(band.id);
  }
  return true;
}
export function editAgentWireLayout(
  doc: Y.Doc,
  action: "cut_wires" | "tie_wires" | "move_tie" | "untie",
  ids: readonly string[],
  point?: WirePoint
) {
  const wires = wiresOf(doc);
  const tie = action === "tie_wires" ? crypto.randomUUID() : ids[0];
  const selected = new Set(ids);
  if ((action === "move_tie" || action === "untie") && ids.length !== 1) {
    return { kind: "refused", code: "invalid_selection" };
  }
  if (
    (action === "cut_wires" || action === "tie_wires") &&
    ids.some((id) => !wires.has(id))
  ) {
    return { kind: "refused", code: "invalid_selection" };
  }
  if (action === "cut_wires") {
    for (const id of ids) {
      wires.delete(id);
    }
    return { kind: "saved" };
  }
  if (!tie || ((action === "tie_wires" || action === "move_tie") && !point)) {
    return { kind: "refused", code: "invalid_position" };
  }
  let changed = 0;
  for (const [id, wire] of wires) {
    const data = wire.get("data");
    if (action === "tie_wires" && !selected.has(id)) {
      continue;
    }
    if (!(data instanceof Y.Map)) {
      return { kind: "refused", code: "invalid_wire_data" };
    }
    const bands = data.get("wireBands") ?? [];
    if (!validWireBands(bands)) {
      return { kind: "refused", code: "invalid_wire_data" };
    }
    if (action !== "tie_wires" && !bands.some((b) => b.id === tie)) {
      continue;
    }
    if (action === "tie_wires" && point) {
      if (bands.length >= 256) {
        return { kind: "refused", code: "size_limit" };
      }
      data.set("wireBands", [
        ...bands,
        {
          id: tie,
          ...point,
          offset: (ids.indexOf(id) - (ids.length - 1) / 2) * 6,
        },
      ]);
    } else if (action === "move_tie" && point) {
      data.set(
        "wireBands",
        bands.map((b) => (b.id === tie ? { ...b, ...point } : b))
      );
    } else {
      const kept = bands.filter((b) => b.id !== tie);
      if (kept.length) {
        data.set("wireBands", kept);
      } else {
        data.delete("wireBands");
      }
    }
    changed++;
  }
  return changed
    ? { kind: "saved", tie }
    : { kind: "refused", code: "unknown_tie" };
}
