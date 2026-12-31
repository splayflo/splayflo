export const NATIVE_PROMPT_LIMITS = {
  bytes: 131_072,
  nodes: 1000,
  nesting: 40,
};

export const NATIVE_PROMPT_BLOCKS = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "listItem",
  "codeBlock",
  "horizontalRule",
]);

export const NATIVE_PROMPT_INLINE = new Set(["hardBreak", "promptReference"]);
