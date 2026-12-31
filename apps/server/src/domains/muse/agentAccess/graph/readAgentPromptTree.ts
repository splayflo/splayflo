import * as Y from "@splayflo/sync/document";
import { AGENT_GRAPH_LIMITS } from "./graphLimits";
import { revisionOf } from "./graphState";
import {
  linkAttributes,
  PROMPT_BLOCK_NAMES,
  type PromptAttributes,
  type PromptChild,
  type PromptElement,
  type PromptMarks,
  type PromptText,
  promptElement,
  promptReference,
  UnsupportedPromptError,
} from "./promptTree";

const SIMPLE_MARKS = new Set(["bold", "italic", "strike", "code"]);

function marksOf(value: unknown): PromptMarks {
  if (value === undefined) {
    return {};
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new UnsupportedPromptError(
      "The saved prompt has an unsupported mark."
    );
  }
  const marks: PromptMarks = {};
  for (const [name, attribute] of Object.entries(value)) {
    if (
      typeof attribute !== "object" ||
      attribute === null ||
      Array.isArray(attribute)
    ) {
      throw new UnsupportedPromptError(
        "The saved prompt has an unsupported mark."
      );
    }
    if (SIMPLE_MARKS.has(name) && Object.keys(attribute).length === 0) {
      marks[name] = {};
    } else if (name === "link" && "href" in attribute) {
      const link = linkAttributes(
        attribute.href,
        "title" in attribute ? attribute.title : null
      );
      if (revisionOf(link) !== revisionOf(attribute)) {
        throw new UnsupportedPromptError(
          "The saved prompt has a link with unsupported attributes."
        );
      }
      marks[name] = link;
    } else {
      throw new UnsupportedPromptError(
        "The saved prompt has a formatting mark that cannot be edited safely."
      );
    }
  }
  return marks;
}

function readText(text: Y.XmlText): PromptText {
  const runs: PromptText["runs"] = [];
  for (const entry of text.toDelta()) {
    const insert: unknown = entry.insert;
    if (typeof insert !== "string") {
      throw new UnsupportedPromptError(
        "The saved prompt contains an unsupported embedded item."
      );
    }
    const attributes = marksOf(entry.attributes);
    if (insert !== "") {
      const previous = runs.at(-1);
      if (
        previous &&
        revisionOf(previous.attributes) === revisionOf(attributes)
      ) {
        previous.insert += insert;
      } else {
        runs.push({ insert, attributes });
      }
    }
  }
  return { type: "text", runs };
}

function attributesOf(element: Y.XmlElement): PromptAttributes {
  const attrs = element.getAttributes();
  switch (element.nodeName) {
    case "heading":
      if (Object.keys(attrs).length === 1 && typeof attrs.level === "number") {
        return { level: attrs.level };
      }
      break;
    case "orderedList":
      if (Object.keys(attrs).length === 1 && typeof attrs.start === "number") {
        return { start: attrs.start };
      }
      break;
    case "codeBlock":
      if (
        Object.keys(attrs).length === 1 &&
        typeof attrs.language === "string"
      ) {
        return { language: attrs.language };
      }
      if (Object.keys(attrs).length === 0) {
        return {};
      }
      break;
    case "promptReference": {
      const reference = promptReference(attrs);
      if (Object.keys(attrs).every((key) => Object.hasOwn(reference, key))) {
        return reference;
      }
      break;
    }
    default:
      if (Object.keys(attrs).length === 0) {
        return {};
      }
  }
  throw new UnsupportedPromptError(
    "The saved prompt contains block attributes that cannot be edited safely."
  );
}

export function readAgentPromptTree(fragment: Y.XmlFragment): PromptElement[] {
  let remaining = AGENT_GRAPH_LIMITS.promptElements;
  function read(value: unknown, depth: number): PromptChild {
    remaining -= 1;
    if (remaining < 0 || depth > AGENT_GRAPH_LIMITS.promptDepth) {
      throw new UnsupportedPromptError(
        "The saved prompt exceeds the supported Markdown structure limits."
      );
    }
    if (value instanceof Y.XmlText) {
      return readText(value);
    }
    if (
      !(
        value instanceof Y.XmlElement &&
        (PROMPT_BLOCK_NAMES.has(value.nodeName) ||
          value.nodeName === "hardBreak" ||
          value.nodeName === "promptReference")
      )
    ) {
      throw new UnsupportedPromptError(
        "The saved prompt contains unsupported Markdown content."
      );
    }
    const children = value.toArray().map((child) => read(child, depth + 1));
    return promptElement(value.nodeName, children, attributesOf(value));
  }
  return fragment.toArray().map((child) => {
    const block = read(child, 0);
    if (block.type !== "element" || !PROMPT_BLOCK_NAMES.has(block.name)) {
      throw new UnsupportedPromptError(
        "The saved prompt has an unsupported top-level element."
      );
    }
    return block;
  });
}
