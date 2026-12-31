import {
  DOMParser,
  DOMSerializer,
  type Node,
  type Schema,
} from "@tiptap/pm/model";

/**
 * A parse that fails `check()`, made schema-valid by one round trip through
 * the schema's DOM serializer and parser (Yjs editor model spec, Decisions,
 * row 28). The parser only builds what the schema allows, so stray inline
 * text is wrapped, an empty item filled, a block inside a paragraph lifted.
 */
export function repairPromptDocument(doc: Node, schema: Schema): Node {
  const container = document.createElement("div");
  container.append(
    DOMSerializer.fromSchema(schema).serializeFragment(doc.content)
  );
  return DOMParser.fromSchema(schema).parse(container);
}
