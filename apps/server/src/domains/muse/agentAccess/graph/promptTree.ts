export type PromptAttributes = Record<string, string | number | null>;
export type PromptMarks = Record<string, PromptAttributes>;

export type PromptText = {
  type: "text";
  runs: { insert: string; attributes: PromptMarks }[];
};
export type PromptElement = {
  type: "element";
  name: string;
  attributes: PromptAttributes;
  children: PromptChild[];
};
export type PromptChild = PromptText | PromptElement;

export class UnsupportedPromptError extends Error {}

export function promptElement(
  name: string,
  children: PromptChild[] = [],
  attributes: PromptAttributes = {}
): PromptElement {
  return { type: "element", name, attributes, children };
}

export const PROMPT_BLOCK_NAMES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "listItem",
  "codeBlock",
  "horizontalRule",
]);

export const PROMPT_REFERENCE_PATTERN = /:muse-ref\[([a-zA-Z0-9%]+)\]/gu;

export function promptReference(value: unknown): PromptAttributes {
  if (
    typeof value !== "object" ||
    value === null ||
    !("edgeId" in value) ||
    typeof value.edgeId !== "string" ||
    value.edgeId === "" ||
    !("kind" in value) ||
    (value.kind !== "image" && value.kind !== "video") ||
    !("name" in value) ||
    typeof value.name !== "string" ||
    !("sourceId" in value) ||
    typeof value.sourceId !== "string" ||
    value.sourceId === ""
  ) {
    throw new UnsupportedPromptError(
      "A reference token is malformed. Copy the full token from the inspected prompt."
    );
  }
  const sourceHandle = "sourceHandle" in value ? value.sourceHandle : null;
  if (sourceHandle !== null && typeof sourceHandle !== "string") {
    throw new UnsupportedPromptError(
      "A reference token is malformed. Copy the full token from the inspected prompt."
    );
  }
  return {
    edgeId: value.edgeId,
    kind: value.kind,
    name: value.name,
    sourceId: value.sourceId,
    sourceHandle,
  };
}

export function linkAttributes(
  href: unknown,
  title: unknown
): PromptAttributes {
  if (
    typeof href !== "string" ||
    !/^(?:https?:\/\/|mailto:)[^\s<>"\\]+$/u.test(href) ||
    (title !== undefined && title !== null && typeof title !== "string")
  ) {
    throw new UnsupportedPromptError(
      "Use an explicit HTTP, HTTPS, or mailto Markdown link."
    );
  }
  return {
    href,
    target: "_blank",
    rel: "noopener noreferrer nofollow",
    class: null,
    title: typeof title === "string" ? title : null,
  };
}
