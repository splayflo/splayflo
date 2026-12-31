import type {
  InventoryConnection,
  InventoryValue,
} from "@splayflo/models/contracts/types";
import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { readCameraPath } from "@/nodes/cameraPath/readCameraPath";
import { orderedKeyframeKey } from "@/nodes/llm/keyframes/orderedKeyframeKey";
import { workOutKeyframeTimes } from "@/nodes/llm/keyframes/workOutKeyframeTimes";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { readInputIntent } from "./readInputIntent";
import { readKeyframeTime } from "./readKeyframeTime";
import type { InputInventory } from "./types";

export function buildInputInventory(
  inputs: readonly LlmResolvedInput[],
  edges: readonly { id: string; data?: unknown }[],
  pending = true,
  orderedKeyframes = false
): InputInventory {
  const images: Map<string, ReturnType<typeof toMediaRef> & {}> = new Map();
  const videos = new Map<string, MediaRef>();
  const rows = new Map<string, LlmResolvedInput[]>();
  const sourceEdges = new Map(edges.map((edge) => [edge.id, edge]));
  const savedTimes = new Map<string, number | undefined>();
  for (const input of inputs) {
    const itemId = orderedKeyframes ? input.orderedItemId : undefined;
    const key =
      itemId === undefined
        ? input.edgeId
        : orderedKeyframeKey(input.edgeId, itemId);
    rows.set(key, [...(rows.get(key) ?? []), input]);
    savedTimes.set(
      key,
      readKeyframeTime(sourceEdges.get(input.edgeId)?.data, itemId)
    );
  }
  const connections: InventoryConnection[] = [];
  for (const [edgeId, items] of rows) {
    const first = items[0];
    if (!first) {
      continue;
    }
    const values: InventoryValue[] = [];
    for (const [index, item] of items.entries()) {
      const valueKey = `${edgeId}:${index}`;
      const ref = toMediaRef(item.payload);
      if (ref?.kind === "audio" || item.datatype === "audio") {
        values.push({ valueKey, datatype: "audio" });
      } else if (ref?.kind === "image") {
        images.set(valueKey, ref);
        values.push({
          valueKey,
          datatype: "image",
          imageFacts: {
            mime: ref.mime,
            bytes: ref.size,
            width: ref.width,
            height: ref.height,
          },
        });
      } else if (ref?.kind === "video") {
        videos.set(valueKey, ref);
        values.push({
          valueKey,
          datatype: "video",
          videoFacts: {
            mime: ref.mime,
            bytes: ref.size,
            width: ref.width,
            height: ref.height,
            durationMs: ref.durationMs,
          },
        });
      } else if (item.datatype === "cameraPath" && item.payload !== undefined) {
        const camera = readCameraPath(item.payload);
        values.push({
          valueKey,
          datatype: "cameraPath",
          ...(camera
            ? {
                cameraPath: {
                  durationSeconds: camera.duration,
                  keyframes: camera.keyframes,
                },
              }
            : {}),
        });
      } else if (
        item.payload !== undefined &&
        item.payload !== null &&
        item.datatype !== "image" &&
        item.datatype !== "video"
      ) {
        values.push({
          valueKey,
          datatype: "text",
          text:
            typeof item.payload === "string"
              ? item.payload
              : JSON.stringify(item.payload),
        });
      }
    }
    connections.push({
      inputKey: edgeId,
      intent: readInputIntent(sourceEdges.get(first.edgeId)?.data),
      datatype:
        first.datatype === "audio" ||
        items.some((item) => toMediaRef(item.payload)?.kind === "audio")
          ? "audio"
          : first.datatype === "image"
            ? "image"
            : first.datatype === "video"
              ? "video"
              : first.datatype === "cameraPath"
                ? "cameraPath"
                : "text",
      shape:
        orderedKeyframes && first.orderedItemId !== undefined
          ? "scalar"
          : (first.shape ?? (items.length > 1 ? "collection" : "scalar")),
      materialization:
        pending &&
        values.length === 0 &&
        (first.payload === undefined ||
          (first.shape === "collection" &&
            Array.isArray(first.payload) &&
            first.payload.length === 0))
          ? "pending"
          : "resolved",
      values,
    });
  }
  return {
    connections: withKeyframeTimes(connections, savedTimes),
    images,
    videos,
  };
}

/**
 * Sets `time` on every included single-picture connection: the wire's saved
 * time, or one worked out among the included pictures. An excluded wire gets
 * none and takes no place in the spread, so excluding it moves nothing else's
 * saved time and including it again brings its own back.
 */
function withKeyframeTimes(
  connections: readonly InventoryConnection[],
  savedTimes: ReadonlyMap<string, number | undefined>
): InventoryConnection[] {
  const isPicture = (connection: InventoryConnection) =>
    connection.datatype === "image" &&
    connection.shape === "scalar" &&
    connection.intent.kind !== "excluded";
  const times = workOutKeyframeTimes(
    connections
      .filter(isPicture)
      .map((connection) => savedTimes.get(connection.inputKey))
  );
  let next = 0;
  return connections.map((connection) => {
    if (!isPicture(connection)) {
      return connection;
    }
    const time = times[next];
    next += 1;
    return time === undefined ? connection : { ...connection, time };
  });
}
