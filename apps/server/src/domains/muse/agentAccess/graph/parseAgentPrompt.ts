import { AGENT_GRAPH_LIMITS } from "./graphLimits";
import {
  linkAttributes,
  type PromptChild,
  type PromptElement,
  type PromptMarks,
  type PromptText,
  promptElement,
  promptReference,
  UnsupportedPromptError,
} from "./promptTree";
import { protectAgentReferenceTokens } from "./protectAgentReferenceTokens";

type References = ReturnType<typeof protectAgentReferenceTokens>;

function propsOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || !("props" in value)) {
    throw new UnsupportedPromptError(
      "The Markdown contains an unsupported element."
    );
  }
  const { props } = value;
  if (typeof props !== "object" || props === null) {
    throw new UnsupportedPromptError(
      "The Markdown contains an unsupported element."
    );
  }
  return { ...props };
}

function childrenOf(props: Record<string, unknown>): unknown[] {
  return Array.isArray(props.children)
    ? props.children
    : props.children === undefined
      ? []
      : [props.children];
}

function elementName(value: unknown): string {
  return typeof value === "object" &&
    value !== null &&
    "type" in value &&
    typeof value.type === "string"
    ? value.type
    : "";
}

const INLINE_MARKS: Record<string, string> = {
  strong: "bold",
  em: "italic",
  del: "strike",
  code: "code",
};

function prependText(
  children: PromptChild[],
  text: string,
  attributes: PromptMarks
): void {
  if (text === "") {
    return;
  }
  const last = children.at(-1);
  if (last?.type === "text") {
    const run = last.runs.at(-1);
    if (run && JSON.stringify(run.attributes) === JSON.stringify(attributes)) {
      run.insert += text;
    } else {
      last.runs.push({ insert: text, attributes });
    }
  } else {
    children.push({ type: "text", runs: [{ insert: text, attributes }] });
  }
}

function inline(
  values: unknown[],
  depth: number,
  references: References,
  children: PromptChild[] = [],
  marks: PromptMarks = {}
): PromptChild[] {
  if (depth > AGENT_GRAPH_LIMITS.promptDepth) {
    throw new UnsupportedPromptError(
      "Reduce the depth of nested Markdown formatting."
    );
  }
  let text = "";
  const flush = () => {
    if (marks.code) {
      prependText(children, references.literal(text), marks);
    } else {
      let start = 0;
      for (const match of references.find(text)) {
        const token = references.token(match[0]);
        if (token === undefined || Object.keys(marks).length !== 0) {
          throw new UnsupportedPromptError(
            "Keep reference tokens outside formatting marks."
          );
        }
        prependText(children, text.slice(start, match.index), marks);
        try {
          const value: unknown = JSON.parse(decodeURIComponent(token.payload));
          children.push(
            promptElement("promptReference", [], promptReference(value))
          );
        } catch {
          throw new UnsupportedPromptError(
            "A reference token is malformed. Copy the full token from the inspected prompt."
          );
        }
        start = match.index + match[0].length;
      }
      prependText(children, text.slice(start), marks);
    }
    text = "";
  };
  for (const value of values) {
    if (typeof value === "string") {
      text += value;
      continue;
    }
    flush();
    const name = elementName(value);
    const props = propsOf(value);
    if (name === "br") {
      if (Object.keys(marks).length !== 0) {
        throw new UnsupportedPromptError(
          "Keep Markdown line breaks outside formatting marks."
        );
      }
      children.push(promptElement("hardBreak"));
      continue;
    }
    const mark = INLINE_MARKS[name];
    const literal = (value: unknown) =>
      typeof value === "string" ? references.literal(value) : value;
    const attributes =
      name === "a"
        ? {
            ...marks,
            link: linkAttributes(literal(props.href), literal(props.title)),
          }
        : mark === undefined
          ? null
          : { ...marks, [mark]: {} };
    if (attributes === null) {
      throw new UnsupportedPromptError(
        "Use native Markdown text, formatting, links, or existing reference tokens. HTML, images, and tables are unsupported."
      );
    }
    inline(childrenOf(props), depth + 1, references, children, attributes);
  }
  flush();
  return children;
}

function blocks(
  values: unknown[],
  references: References,
  depth = 0
): PromptElement[] {
  if (depth > AGENT_GRAPH_LIMITS.promptDepth) {
    throw new UnsupportedPromptError(
      "Reduce the depth of nested Markdown blocks."
    );
  }
  const result: PromptElement[] = [];
  let pending: unknown[] = [];
  const flushParagraph = () => {
    if (pending.length > 0) {
      result.push(
        promptElement("paragraph", inline(pending, depth, references))
      );
      pending = [];
    }
  };
  for (const value of values) {
    const name = elementName(value);
    if (
      typeof value === "string" ||
      name === "br" ||
      name === "a" ||
      INLINE_MARKS[name] !== undefined
    ) {
      pending.push(value);
      continue;
    }
    flushParagraph();
    const props = propsOf(value);
    const childValues = childrenOf(props);
    switch (name) {
      case "p":
        result.push(
          promptElement("paragraph", inline(childValues, depth, references))
        );
        break;
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6":
        result.push(
          promptElement("heading", inline(childValues, depth, references), {
            level: Number(name.slice(1)),
          })
        );
        break;
      case "blockquote": {
        const quoted = blocks(childValues, references, depth + 1);
        const paragraph = quoted[0];
        if (
          quoted.length !== 1 ||
          paragraph?.name !== "paragraph" ||
          paragraph.children.some((child) =>
            child.type === "element"
              ? child.name === "hardBreak"
              : child.runs.some(({ insert }) => insert.includes("\n"))
          )
        ) {
          throw new UnsupportedPromptError(
            "Use a single-line block quote. The native editor parses multiline quotes differently."
          );
        }
        result.push(promptElement("blockquote", quoted));
        break;
      }
      case "ol":
      case "ul":
        if (
          name === "ol" &&
          (typeof props.start !== "number" ||
            !Number.isSafeInteger(props.start) ||
            props.start < 1)
        ) {
          throw new UnsupportedPromptError(
            "Start an ordered list with a positive whole number."
          );
        }
        result.push(
          promptElement(
            name === "ol" ? "orderedList" : "bulletList",
            childValues.map((child) => {
              const item = propsOf(child);
              const content = blocks(childrenOf(item), references, depth + 1);
              if (
                elementName(child) !== "li" ||
                item.checked !== undefined ||
                content[0]?.name !== "paragraph"
              ) {
                throw new UnsupportedPromptError(
                  "Use ordinary Markdown list items beginning with text."
                );
              }
              return promptElement("listItem", content);
            }),
            name === "ol" && typeof props.start === "number"
              ? { start: props.start }
              : {}
          )
        );
        break;
      case "hr":
        result.push(promptElement("horizontalRule"));
        break;
      case "pre": {
        const language =
          typeof props.language === "string" ? props.language : null;
        if (language !== null && !/^[\w+-]+$/u.test(language)) {
          throw new UnsupportedPromptError(
            "Use a single code fence language tag."
          );
        }
        if (childValues.some((child) => typeof child !== "string")) {
          throw new UnsupportedPromptError(
            "Use a plain Markdown fenced code block."
          );
        }
        const text = references
          .literal(childValues.join(""))
          .replace(/\n$/u, "");
        result.push(
          promptElement(
            "codeBlock",
            text === ""
              ? []
              : [
                  {
                    type: "text",
                    runs: [{ insert: text, attributes: {} }],
                  } satisfies PromptText,
                ],
            language === null ? {} : { language }
          )
        );
        break;
      }
      default:
        throw new UnsupportedPromptError(
          "Use native Markdown blocks. HTML, images, tables, and task lists are unsupported."
        );
    }
  }
  flushParagraph();
  return result;
}

export function parseAgentPrompt(markdown: string): PromptElement[] {
  if (markdown.length > AGENT_GRAPH_LIMITS.markdownCharacters) {
    throw new UnsupportedPromptError(
      "Shorten the prompt to the advertised Markdown limit."
    );
  }
  const normalized = markdown.replace(/\r\n?/gu, "\n");
  if (normalized.trim() === "") {
    return [promptElement("paragraph")];
  }
  // Muse's parser assigns additional paragraph nodes to runs of blank lines.
  // Avoid silently collapsing those runs in Bun's CommonMark parser.
  if (/\n(?:[ \t]*\n){2}/u.test(normalized) || normalized.includes("\0")) {
    throw new UnsupportedPromptError(
      "Use one blank line between Markdown blocks and remove null characters."
    );
  }
  if (/[ \t]+\n?$/u.test(normalized)) {
    throw new UnsupportedPromptError(
      "Remove trailing whitespace from the end of the prompt before editing."
    );
  }
  const references = protectAgentReferenceTokens(normalized);
  const ast: unknown = Bun.markdown.react(references.text, undefined, {
    autolinks: true,
  });
  const result = blocks(childrenOf(propsOf(ast)), references);
  if (result.length === 0) {
    throw new UnsupportedPromptError("The Markdown has no supported content.");
  }
  return result;
}
