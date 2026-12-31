import type * as Y from "yjs";

/** Every named root type's `toJSON()`, by name. Name them first (`loadDoc`). */
export function docJson(doc: Y.Doc): Record<string, unknown> {
  const json: Record<string, unknown> = {};
  for (const [name, type] of doc.share) {
    json[name] = type.toJSON();
  }
  return json;
}
