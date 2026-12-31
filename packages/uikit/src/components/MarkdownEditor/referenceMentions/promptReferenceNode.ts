import { Node } from "@tiptap/core";
import { PROMPT_REFERENCE_PREFIX } from "./constants";
import { encodePromptReferenceToken } from "./encodePromptReferenceToken";
import { isPromptReferenceMention } from "./isPromptReferenceMention";
import { readPromptReferenceToken } from "./readPromptReferenceToken";

/** The atom carries the wire identity through the editor, Markdown export, and Yjs. */
export const PromptReferenceNode = Node.create({
  name: "promptReference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: false,
  addAttributes() {
    return {
      edgeId: { default: "" },
      sourceId: { default: "" },
      sourceHandle: { default: null },
      kind: { default: "image" },
      name: { default: "" },
    };
  },
  renderHTML({ node }) {
    const mention = node.attrs;
    return isPromptReferenceMention(mention)
      ? [
          "span",
          { "data-prompt-reference": encodePromptReferenceToken(mention) },
          `@${mention.name}`,
        ]
      : ["span", {}, "Missing reference"];
  },
  parseHTML() {
    return [
      {
        tag: "span[data-prompt-reference]",
        getAttrs: (element) =>
          readPromptReferenceToken(
            element.getAttribute("data-prompt-reference") ?? ""
          )?.mention ?? false,
      },
    ];
  },
  renderText({ node }) {
    return isPromptReferenceMention(node.attrs)
      ? `@${node.attrs.name}`
      : "Missing reference";
  },
  markdownTokenizer: {
    name: "promptReference",
    level: "inline",
    start: (src) => src.indexOf(PROMPT_REFERENCE_PREFIX),
    tokenize(src) {
      const token = readPromptReferenceToken(src);
      if (token) {
        return { type: "promptReference", ...token };
      }
    },
  },
  parseMarkdown(token, helpers) {
    return helpers.createNode("promptReference", token.mention);
  },
  renderMarkdown(node) {
    return isPromptReferenceMention(node.attrs)
      ? encodePromptReferenceToken(node.attrs)
      : "";
  },
});
