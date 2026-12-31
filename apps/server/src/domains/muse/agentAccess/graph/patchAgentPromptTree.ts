import * as Y from "@splayflo/sync/document";
import { alignPromptChildren } from "./alignPromptChildren";
import { revisionOf } from "./graphState";
import {
  type PromptChild,
  type PromptElement,
  type PromptText,
  UnsupportedPromptError,
} from "./promptTree";

function createChild(child: PromptChild): Y.XmlText | Y.XmlElement {
  if (child.type === "text") {
    const text = new Y.XmlText();
    text.applyDelta(child.runs);
    return text;
  }
  const element = new Y.XmlElement(child.name);
  for (const [key, value] of Object.entries(child.attributes)) {
    if (value !== null) {
      widenElement(element).setAttribute(key, value);
    }
  }
  element.insert(0, child.children.map(createChild));
  return element;
}

function patchText(
  text: Y.XmlText,
  before: PromptText,
  after: PromptText
): void {
  if (revisionOf(before) === revisionOf(after)) {
    return;
  }
  const oldText = before.runs.map(({ insert }) => insert).join("");
  const newText = after.runs.map(({ insert }) => insert).join("");
  const left = Array.from(oldText);
  const right = Array.from(newText);
  let first = 0;
  let lastLeft = left.length;
  let lastRight = right.length;
  while (
    first < lastLeft &&
    first < lastRight &&
    left[first] === right[first]
  ) {
    first += 1;
  }
  while (
    first < lastLeft &&
    first < lastRight &&
    left[lastLeft - 1] === right[lastRight - 1]
  ) {
    lastLeft -= 1;
    lastRight -= 1;
  }
  const leftMiddle = left.slice(first, lastLeft);
  const rightMiddle = right.slice(first, lastRight);
  if (leftMiddle.length * rightMiddle.length > 250_000) {
    throw new UnsupportedPromptError(
      "Edit smaller portions of this long paragraph in separate requests to retain its text identities."
    );
  }
  const pairs = alignPromptChildren(leftMiddle, rightMiddle);
  let position = left.slice(0, first).join("").length;
  let leftIndex = 0;
  let rightIndex = 0;
  for (const [old, next] of [
    ...pairs,
    [leftMiddle.length, rightMiddle.length],
  ]) {
    const deleted = leftMiddle.slice(leftIndex, old).join("").length;
    const inserted = rightMiddle.slice(rightIndex, next).join("");
    if (deleted > 0) {
      text.delete(position, deleted);
    }
    if (inserted !== "") {
      text.insert(position, inserted, {});
    }
    position += inserted.length + (leftMiddle[old]?.length ?? 0);
    leftIndex = old + 1;
    rightIndex = next + 1;
  }

  const beforeMarks: string[] = [];
  let oldOffset = 0;
  for (const entry of text.toDelta()) {
    const insert: unknown = entry.insert;
    if (typeof insert !== "string") {
      throw new UnsupportedPromptError(
        "The saved prompt contains an unsupported embedded item."
      );
    }
    const marks = revisionOf(entry.attributes ?? {});
    for (let index = 0; index < insert.length; index += 1) {
      beforeMarks[oldOffset + index] = marks;
    }
    oldOffset += insert.length;
  }
  position = 0;
  for (const { insert, attributes } of after.runs) {
    const wanted = revisionOf(attributes);
    const changes = {
      bold: null,
      italic: null,
      strike: null,
      code: null,
      link: null,
      ...attributes,
    };
    let runStart: number | null = null;
    const end = position + insert.length;
    for (let index = position; index <= end; index += 1) {
      const match = index === end || beforeMarks[index] === wanted;
      if (match) {
        if (runStart !== null) {
          text.format(runStart, index - runStart, changes);
          runStart = null;
        }
      } else {
        runStart ??= index;
      }
    }
    position = end;
  }
}

function compatibleKey(child: PromptChild): string {
  if (child.type === "text") {
    return "text";
  }
  // Existing reference atoms may be retained by identity only.
  return child.name === "promptReference" ? revisionOf(child) : child.name;
}

function alignment(
  before: PromptChild[],
  after: PromptChild[]
): [number, number][] {
  const exact = alignPromptChildren(
    before.map(revisionOf),
    after.map(revisionOf)
  );
  const result: [number, number][] = [];
  let beginLeft = 0;
  let beginRight = 0;
  for (const [left, right] of [...exact, [before.length, after.length]]) {
    const middle = alignPromptChildren(
      before.slice(beginLeft, left).map(compatibleKey),
      after.slice(beginRight, right).map(compatibleKey)
    );
    for (const [x, y] of middle) {
      result.push([beginLeft + x, beginRight + y]);
    }
    if (left < before.length) {
      result.push([left, right]);
    }
    beginLeft = left + 1;
    beginRight = right + 1;
  }
  return result;
}

function patchChildren(
  fragment: Y.XmlFragment,
  before: PromptChild[],
  after: PromptChild[]
): void {
  const pairs = alignment(before, after);
  const existing = fragment.toArray();
  let endLeft = before.length;
  let endRight = after.length;
  for (const [left, right] of [...pairs].reverse().concat([[-1, -1]])) {
    if (endLeft > left + 1) {
      fragment.delete(left + 1, endLeft - left - 1);
    }
    if (endRight > right + 1) {
      fragment.insert(
        left + 1,
        after.slice(right + 1, endRight).map(createChild)
      );
    }
    const old = before[left];
    const next = after[right];
    const child = existing[left];
    if (
      old?.type === "text" &&
      next?.type === "text" &&
      child instanceof Y.XmlText
    ) {
      patchText(child, old, next);
    } else if (
      old?.type === "element" &&
      next?.type === "element" &&
      child instanceof Y.XmlElement
    ) {
      if (revisionOf(old.attributes) !== revisionOf(next.attributes)) {
        for (const key of Object.keys(old.attributes)) {
          if (!Object.hasOwn(next.attributes, key)) {
            child.removeAttribute(key);
          }
        }
        // The markup schema stores numeric native attributes (e.g. heading level).
        const element = widenElement(child);
        for (const [key, value] of Object.entries(next.attributes)) {
          if (value !== null && old.attributes[key] !== value) {
            element.setAttribute(key, value);
          }
        }
      }
      patchChildren(child, old.children, next.children);
    }
    endLeft = left;
    endRight = right;
  }
}

// Yjs' default XML generic types attributes as strings. Its native
// representation also supports numeric attributes written by y-tiptap.
function widenElement(
  element: Y.XmlElement
): Y.XmlElement<Record<string, string | number>> {
  return element;
}

export function patchAgentPromptTree(
  fragment: Y.XmlFragment,
  before: PromptElement[],
  after: PromptElement[]
): void {
  patchChildren(fragment, before, after);
}
