import * as Y from "@splayflo/sync/document";
import { AgentGraphEditError } from "./AgentGraphEditError";
import { wiresOf } from "./graphState";
import type { AgentStoredWire } from "./types";

type WireFields = AgentStoredWire["fields"];
type WireValue = WireFields[string];

export function isAgentWireValue(
  value: unknown,
  depth = 0
): value is WireValue {
  if (
    value === null ||
    typeof value === "boolean" ||
    typeof value === "string" ||
    (typeof value === "number" && Number.isFinite(value))
  ) {
    return true;
  }
  if (typeof value !== "object" || depth > 12) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.every((item) => isAgentWireValue(item, depth + 1));
  }
  return (
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null) &&
    Object.values(value).every((item) => isAgentWireValue(item, depth + 1))
  );
}

export function readAgentWireFields(
  map: Y.Map<unknown>,
  operation: number
): WireFields {
  const values = new Map<string, WireValue>();
  for (const [key, value] of map) {
    const field =
      key === "data" && value instanceof Y.Map ? value.toJSON() : value;
    if (!isAgentWireValue(field)) {
      throw new AgentGraphEditError(
        "unsupported_connection",
        operation,
        "This wire has unsupported data. Remove it in Muse."
      );
    }
    values.set(key, structuredClone(field));
  }
  return Object.fromEntries(values);
}

export function writeAgentWireFields(
  doc: Y.Doc,
  id: string,
  fields: WireFields
): void {
  const map = new Y.Map<unknown>();
  wiresOf(doc).set(id, map);
  for (const [key, value] of Object.entries(fields)) {
    if (
      key === "data" &&
      typeof value === "object" &&
      value !== null &&
      !Array.isArray(value)
    ) {
      const data = new Y.Map<unknown>();
      map.set("data", data);
      for (const [field, content] of Object.entries(value)) {
        data.set(field, structuredClone(content));
      }
    } else {
      map.set(key, structuredClone(value));
    }
  }
}
