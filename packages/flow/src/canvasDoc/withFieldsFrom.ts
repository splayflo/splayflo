import type { Edge, Node } from "@xyflow/react";
import { DATA_KEY } from "./canvasDocLayout";
import { fieldOf } from "./fieldOf";
import { withField } from "./withField";
import { withoutField } from "./withoutField";

/**
 * A copy of `element` with each named field taken from `source`: a top-level
 * field by its name, a data key as `data.<key>` (`dataFieldKey`). A field
 * `source` lacks is removed; every other key stays in its place. No field
 * answers `element` itself.
 */
export function withFieldsFrom<T extends Node | Edge>(
  element: T,
  source: Node | Edge,
  fields: ReadonlySet<string>
): T {
  let patched = element;
  for (const field of fields) {
    if (field.startsWith(`${DATA_KEY}.`)) {
      const key = field.slice(DATA_KEY.length + 1);
      const data: Record<string, unknown> = { ...(patched.data ?? {}) };
      if (source.data !== undefined && key in source.data) {
        data[key] = source.data[key];
      } else {
        Reflect.deleteProperty(data, key);
      }
      patched = withField(patched, DATA_KEY, data);
      continue;
    }
    const value = fieldOf(source, field);
    patched =
      value === undefined
        ? withoutField(patched, field)
        : withField(patched, field, value);
  }
  return patched;
}
