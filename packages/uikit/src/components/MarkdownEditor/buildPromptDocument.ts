import { elementFromString } from "@tiptap/core";
import { DOMParser, type Node } from "@tiptap/pm/model";
import type { PromptMarkdown } from "./getPromptMarkdown";
import { isValidDocument } from "./isValidDocument";
import { plainPromptDocument } from "./plainPromptDocument";
import { repairPromptDocument } from "./repairPromptDocument";

export type BuiltPrompt = {
  /** A schema-valid document: `check()` passes. */
  doc: Node;
  /** True when the string is kept as plain text (spec Decisions, row 29). */
  plain: boolean;
};

const hasText = (doc: Node): boolean =>
  doc
    .textBetween(0, doc.content.size, "", (leaf) =>
      leaf.type.name === "promptReference" ? "@" : ""
    )
    .trim() !== "";

/** The document, or null when the last resort applies. */
function buildMarkdown(markdown: string, context: PromptMarkdown): Node | null {
  const { schema, manager } = context;
  const parsed = schema.nodeFromJSON(manager.parse(markdown));
  const built = isValidDocument(parsed)
    ? parsed
    : repairPromptDocument(parsed, schema);
  if (!isValidDocument(built)) {
    return null;
  }
  if (hasText(built)) {
    return built;
  }
  // An empty parse (a table-only prompt), or one with no text (`<br>`):
  // Tiptap's own route for HTML content.
  const html = DOMParser.fromSchema(schema).parse(elementFromString(markdown));
  return isValidDocument(html) && hasText(html) ? html : null;
}

/**
 * A prompt string as the document a bound editor shows (Yjs editor model
 * spec §5, "The build rule"). The Markdown parse, repaired by a DOM round
 * trip when it fails `check()`; a non-blank string whose document has no
 * text takes the HTML route. When that still fails `check()`, still has no
 * text, or throws, the string is kept as plain text, one paragraph per line.
 * A blank string is one empty paragraph.
 */
export function buildPromptDocument(
  markdown: string,
  context: PromptMarkdown
): BuiltPrompt {
  const { schema } = context;
  if (markdown.trim() === "") {
    return { doc: plainPromptDocument("", schema), plain: false };
  }
  try {
    const doc = buildMarkdown(markdown, context);
    if (doc !== null) {
      return { doc, plain: false };
    }
  } catch (error) {
    console.error("Prompt: building from Markdown failed", error);
  }
  return { doc: plainPromptDocument(markdown, schema), plain: true };
}
