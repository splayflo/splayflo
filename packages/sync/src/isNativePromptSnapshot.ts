import { isRecord } from "./isRecord";
import {
  NATIVE_PROMPT_BLOCKS,
  NATIVE_PROMPT_INLINE,
  NATIVE_PROMPT_LIMITS,
} from "./nativePromptSnapshotConstants";
import type {
  NativePromptAttributes,
  NativePromptChild,
  NativePromptMark,
  NativePromptSnapshot,
} from "./nativePromptSnapshotTypes";

function isAttributes(value: unknown): value is NativePromptAttributes {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (attribute) =>
        attribute === null ||
        typeof attribute === "string" ||
        typeof attribute === "boolean" ||
        (typeof attribute === "number" && Number.isFinite(attribute))
    )
  );
}

const MARKS = new Set([
  "bold",
  "code",
  "italic",
  "link",
  "strike",
  "underline",
]);

function allowedLink(
  value: NativePromptAttributes[string] | undefined
): boolean {
  if (value === null) {
    return true;
  }
  if (typeof value !== "string") {
    return false;
  }
  const parsed = URL.parse(value, "https://muse.invalid");
  return (
    parsed !== null &&
    [
      "https:",
      "http:",
      "ftp:",
      "ftps:",
      "mailto:",
      "tel:",
      "callto:",
      "sms:",
      "cid:",
      "xmpp:",
    ].includes(parsed.protocol)
  );
}

function isMarks(value: unknown): value is NativePromptMark {
  return (
    isRecord(value) &&
    Object.entries(value).every(([name, attributes]) => {
      if (!(MARKS.has(name) && isAttributes(attributes))) {
        return false;
      }
      if (name !== "link") {
        return Object.keys(attributes).length === 0;
      }
      return (
        Object.keys(attributes).every((key) =>
          ["href", "target", "rel", "class", "title"].includes(key)
        ) &&
        allowedLink(attributes.href) &&
        Object.values(attributes).every(
          (attribute) => attribute === null || typeof attribute === "string"
        )
      );
    })
  );
}

function legalAttributes(name: string, attrs: NativePromptAttributes): boolean {
  const keys = Object.keys(attrs);
  switch (name) {
    case "heading":
      return (
        keys.length === 1 &&
        typeof attrs.level === "number" &&
        Number.isInteger(attrs.level) &&
        attrs.level >= 1 &&
        attrs.level <= 6
      );
    case "orderedList":
      return keys.length === 1 && Number.isSafeInteger(attrs.start);
    case "codeBlock":
      return (
        keys.length === 0 ||
        (keys.length === 1 && typeof attrs.language === "string")
      );
    case "promptReference":
      return (
        keys.every((key) =>
          ["edgeId", "sourceId", "sourceHandle", "kind", "name"].includes(key)
        ) &&
        typeof attrs.edgeId === "string" &&
        attrs.edgeId !== "" &&
        typeof attrs.sourceId === "string" &&
        attrs.sourceId !== "" &&
        (attrs.sourceHandle === undefined ||
          attrs.sourceHandle === null ||
          typeof attrs.sourceHandle === "string") &&
        (attrs.kind === "image" || attrs.kind === "video") &&
        typeof attrs.name === "string"
      );
    default:
      return keys.length === 0;
  }
}

function legalChild(
  parent: string,
  child: NativePromptChild,
  index: number
): boolean {
  switch (parent) {
    case "paragraph":
    case "heading":
      return child.type === "text" || NATIVE_PROMPT_INLINE.has(child.name);
    case "codeBlock":
      return (
        child.type === "text" &&
        child.delta.every(
          (run) =>
            run.attributes === undefined ||
            Object.keys(run.attributes).length === 0
        )
      );
    case "bulletList":
    case "orderedList":
      return child.type === "element" && child.name === "listItem";
    case "listItem":
      if (index === 0) {
        return child.type === "element" && child.name === "paragraph";
      }
      break;
    case "horizontalRule":
    case "hardBreak":
    case "promptReference":
      return false;
    default:
      break;
  }
  return (
    child.type === "element" &&
    child.name !== "listItem" &&
    NATIVE_PROMPT_BLOCKS.has(child.name)
  );
}

export function isNativePromptSnapshot(
  value: unknown
): value is NativePromptSnapshot {
  if (!Array.isArray(value) || value.length === 0) {
    return false;
  }
  let remaining = NATIVE_PROMPT_LIMITS.nodes;
  function read(child: unknown, depth: number): child is NativePromptChild {
    remaining -= 1;
    if (
      remaining < 0 ||
      depth > NATIVE_PROMPT_LIMITS.nesting ||
      !isRecord(child)
    ) {
      return false;
    }
    if (child.type === "text") {
      return (
        Object.keys(child).every((key) => key === "type" || key === "delta") &&
        Array.isArray(child.delta) &&
        child.delta.length <= NATIVE_PROMPT_LIMITS.nodes &&
        child.delta.every(
          (run: unknown) =>
            isRecord(run) &&
            typeof run.insert === "string" &&
            run.insert.length > 0 &&
            Object.keys(run).every(
              (key) => key === "insert" || key === "attributes"
            ) &&
            (run.attributes === undefined || isMarks(run.attributes))
        )
      );
    }
    if (
      child.type !== "element" ||
      typeof child.name !== "string" ||
      !(
        NATIVE_PROMPT_BLOCKS.has(child.name) ||
        NATIVE_PROMPT_INLINE.has(child.name)
      ) ||
      !isAttributes(child.attributes) ||
      !legalAttributes(child.name, child.attributes) ||
      !Array.isArray(child.children) ||
      !Object.keys(child).every((key) =>
        ["type", "name", "attributes", "children"].includes(key)
      )
    ) {
      return false;
    }
    const { name, children } = child;
    if (
      ["bulletList", "orderedList", "listItem", "blockquote"].includes(name) &&
      children.length === 0
    ) {
      return false;
    }
    return children.every(
      (entry: unknown, index) =>
        read(entry, depth + 1) && legalChild(name, entry, index)
    );
  }
  return value.every(
    (block: unknown, index) => read(block, 0) && legalChild("doc", block, index)
  );
}
