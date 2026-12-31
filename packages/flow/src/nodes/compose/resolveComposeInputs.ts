import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { readImagePayload } from "@/nodes/parallaxScene/readImagePayload";
import { readRenderKey } from "./readRenderKey";
import type { ComposeInput, ComposeSourceArgs, ComposeWire } from "./types";

/**
 * One input per live wire into compose-in, in wire order. A layer renders the
 * picture its wire pulled, else the one its source serves now; `changed` says
 * the source serves a different one, which the person may pull.
 */
export function resolveComposeInputs(
  args: ComposeSourceArgs & { wires: readonly ComposeWire[] }
): ComposeInput[] {
  const inputs: ComposeInput[] = [];
  for (const wire of args.wires) {
    const source = args.sources.find(
      (candidate) => candidate.id === wire.source
    );
    if (!source) {
      continue;
    }
    const handle = wire.sourceHandle ?? "";
    const datatype =
      args.resolveDatatype?.(source, handle) ??
      args.handleDatatypes[handle] ??
      "";
    const base = {
      edgeId: wire.edgeId,
      index: wire.index,
      label: getSourceLabel(source),
      datatype,
      settings: wire.settings,
      unreadable: wire.unreadable,
      image: null,
      upstream: null,
      upstreamKey: null,
      changed: false,
      several: false,
    };
    if (wire.loops) {
      inputs.push({ ...base, skipped: "loop" });
      continue;
    }
    if (datatype !== "image") {
      inputs.push({ ...base, skipped: "datatype" });
      continue;
    }
    const payload = args.resolveSourcePayload(
      source,
      wire.sourceHandle,
      args.runs,
      args.completions
    );
    const served = readImagePayload(payload);
    const upstreamKey = served.image === null ? null : readRenderKey(payload);
    inputs.push({
      ...base,
      image: wire.pulled ?? served.image,
      upstream: served.image,
      upstreamKey,
      // When both pictures name their render, those are compared: two devices
      // drawing the same thing make files with different assets.
      changed:
        wire.pulled !== null &&
        served.image !== null &&
        (upstreamKey !== null && wire.pulledKey !== null
          ? upstreamKey !== wire.pulledKey
          : served.image.assetId !== wire.pulled.assetId),
      // A pulled picture is what renders, so a source that now gives several
      // images blocks only a wire that has pulled nothing yet.
      several: wire.pulled === null && served.several,
      skipped: null,
    });
  }
  return inputs;
}
