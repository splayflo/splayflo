import type { Node, Schema } from "@tiptap/pm/model";

/**
 * A prompt the converters cannot build as Markdown, as plain text: one
 * paragraph per line of the raw string (Yjs editor model spec, Decisions,
 * row 29).
 */
export function plainPromptDocument(text: string, schema: Schema): Node {
  return schema.node(
    "doc",
    null,
    text
      .split("\n")
      .map((line) =>
        schema.node("paragraph", null, line === "" ? [] : [schema.text(line)])
      )
  );
}
