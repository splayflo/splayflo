import { describe, expect, test } from "bun:test";
import * as Y from "yjs";
import {
  DATA_KEY,
  EDGES_MAP,
  LOCAL_ORIGIN,
  NODES_MAP,
  SEED_ORIGIN,
} from "@/canvasDoc/canvasDocLayout";

/**
 * The text-undo gate (Yjs editor model spec, Decisions row 25; Testing, "The
 * text-undo gate"). Muse's prompts become Yjs text in step 3, and step 3 cannot
 * merge until this passes. Yjs 13.6.33 fails it: undo follows a restored run
 * from its first id only, so typing that splits a run an undo restored leaves
 * the run's tail behind (`patches/yjs@13.6.33.patch`).
 *
 * The undo manager is set up as the canvas history sets up its own
 * (`createYjsCanvasHistory`): scope `nodes` and `edges`, an infinite capture
 * timeout, `null` untracked, steps split by `stopCapturing`, one item undone
 * at a time, and an item that came back to where it began undone silently.
 * Prompt writes carry y-tiptap's sync origin in Muse; a stand-in plays it here.
 */

/** Plays y-tiptap's `ySyncPluginKey`, the origin of every prompt edit. */
const PROMPT_SYNC = { prompt: "sync" };

const SESSIONS = 10_000;
const STEPS = 60;
/** Each test runs a slice of the sessions, to stay inside the per-test timeout. */
const SLICES = 4;

type Prompt = {
  doc: Y.Doc;
  scope: Y.Map<unknown>;
  node: Y.Map<unknown>;
  fragment: Y.XmlFragment;
  other: Y.XmlFragment;
  um: Y.UndoManager;
};

function createPrompt(paragraphs: readonly string[]): Prompt {
  const doc = new Y.Doc();
  const nodes = doc.getMap<unknown>(NODES_MAP);
  const edges = doc.getMap<unknown>(EDGES_MAP);
  const node = new Y.Map<unknown>();
  const data = new Y.Map<unknown>();
  const fragment = new Y.XmlFragment();
  const other = new Y.XmlFragment();
  doc.transact(() => {
    nodes.set("n1", node);
    node.set(DATA_KEY, data);
    data.set("userPrompt", fragment);
    data.set("systemPrompt", other);
    fragment.insert(0, paragraphs.map(paragraphOf));
    other.insert(0, [paragraphOf("You write shot lists.")]);
  }, SEED_ORIGIN);
  const um = new Y.UndoManager([nodes, edges], {
    captureTimeout: Number.POSITIVE_INFINITY,
    trackedOrigins: new Set<unknown>([PROMPT_SYNC]),
  });
  return { doc, scope: nodes, node, fragment, other, um };
}

/** A paragraph as y-tiptap builds one: no text child when it is empty. */
function paragraphOf(text: string): Y.XmlElement {
  const paragraph = new Y.XmlElement("paragraph");
  if (text !== "") {
    paragraph.insert(0, [textOf(text)]);
  }
  return paragraph;
}

function textOf(text: string): Y.XmlText {
  const node = new Y.XmlText();
  node.insert(0, text);
  return node;
}

function paragraphs(fragment: Y.XmlFragment): Y.XmlElement[] {
  return fragment
    .toArray()
    .filter((child): child is Y.XmlElement => child instanceof Y.XmlElement);
}

function textChild(paragraph: Y.XmlElement): Y.XmlText | null {
  const first = paragraph.length > 0 ? paragraph.get(0) : null;
  return first instanceof Y.XmlText ? first : null;
}

function paragraphText(paragraph: Y.XmlElement): string {
  return textChild(paragraph)?.toString() ?? "";
}

function texts(fragment: Y.XmlFragment): string[] {
  return paragraphs(fragment).map(paragraphText);
}

/** The oracle's view of a fragment: its paragraphs, joined by ¶. */
function render(fragment: Y.XmlFragment): string {
  return texts(fragment).join("¶");
}

/** lib0's `simpleDiffString`, which y-tiptap's `updateYText` uses (ASCII only). */
function simpleDiff(
  before: string,
  after: string
): { index: number; remove: number; insert: string } {
  let left = 0;
  while (
    left < before.length &&
    left < after.length &&
    before[left] === after[left]
  ) {
    left += 1;
  }
  let right = 0;
  while (
    right + left < before.length &&
    right + left < after.length &&
    before.at(-right - 1) === after.at(-right - 1)
  ) {
    right += 1;
  }
  return {
    index: left,
    remove: before.length - left - right,
    insert: after.slice(left, after.length - right),
  };
}

/** What y-tiptap writes when a paragraph's text changes. */
function setParagraphText(paragraph: Y.XmlElement, next: string): void {
  const node = textChild(paragraph);
  if (node === null) {
    if (next !== "") {
      paragraph.insert(0, [textOf(next)]);
    }
    return;
  }
  const { index, remove, insert } = simpleDiff(node.toString(), next);
  if (remove > 0) {
    node.delete(index, remove);
  }
  if (insert !== "") {
    node.insert(index, insert);
  }
}

function paragraphAt(prompt: Prompt, index: number): Y.XmlElement {
  const paragraph = paragraphs(prompt.fragment)[index];
  if (paragraph === undefined) {
    throw new Error(`No paragraph ${index} in ${render(prompt.fragment)}`);
  }
  return paragraph;
}

type Caret = { paragraph: number; offset: number };

/**
 * One user action on the prompt. `pause` starts a new undo step; without it
 * the action joins the step on top, as typing does before the 500 ms pause.
 */
type Edit =
  | { kind: "type"; at: Caret; text: string }
  | { kind: "backspace"; at: Caret; count: number }
  | { kind: "replace"; from: Caret; to: Caret; text: string }
  | { kind: "enter"; at: Caret }
  | { kind: "join"; paragraph: number };

type Op =
  | (Edit & { pause: boolean })
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "untracked"; target: "name" | "systemPrompt"; text: string };

/** One transaction with the prompt's sync origin: one keystroke. */
type Stroke = (write: () => void) => void;

function keystroke(prompt: Prompt, write: () => void): void {
  prompt.doc.transact(write, PROMPT_SYNC);
}

/** Backspace at a paragraph's start, or Delete at the end of the one above. */
function joinParagraphs(prompt: Prompt, index: number): void {
  const upper = paragraphAt(prompt, index);
  const lower = paragraphAt(prompt, index + 1);
  const upperText = paragraphText(upper);
  const lowerText = paragraphText(lower);
  // y-tiptap keeps the paragraph whose ProseMirror content survives the join
  // whole: an empty side is dropped, else the upper one takes the lower text.
  if (lowerText === "") {
    prompt.fragment.delete(index + 1, 1);
  } else if (upperText === "") {
    prompt.fragment.delete(index, 1);
  } else {
    setParagraphText(upper, upperText + lowerText);
    prompt.fragment.delete(index + 1, 1);
  }
}

/** Applies one edit, one transaction per keystroke, as y-tiptap writes it. */
function applyEdit(prompt: Prompt, edit: Edit, stroke: Stroke): void {
  switch (edit.kind) {
    case "type": {
      let offset = edit.at.offset;
      for (const char of edit.text) {
        const paragraph = paragraphAt(prompt, edit.at.paragraph);
        const text = paragraphText(paragraph);
        const at = offset;
        stroke(() =>
          setParagraphText(paragraph, text.slice(0, at) + char + text.slice(at))
        );
        offset += 1;
      }
      return;
    }
    case "backspace": {
      let { paragraph: index, offset } = edit.at;
      for (let press = 0; press < edit.count; press += 1) {
        if (offset > 0) {
          const paragraph = paragraphAt(prompt, index);
          const text = paragraphText(paragraph);
          const at = offset;
          stroke(() =>
            setParagraphText(paragraph, text.slice(0, at - 1) + text.slice(at))
          );
          offset -= 1;
        } else if (index > 0) {
          const above = paragraphText(paragraphAt(prompt, index - 1));
          const joinAt = index - 1;
          stroke(() => joinParagraphs(prompt, joinAt));
          index -= 1;
          offset = above.length;
        }
      }
      return;
    }
    case "replace": {
      const { from, to } = edit;
      const first = paragraphAt(prompt, from.paragraph);
      const head = paragraphText(first).slice(0, from.offset);
      const tail = paragraphText(paragraphAt(prompt, to.paragraph)).slice(
        to.offset
      );
      stroke(() => {
        // ProseMirror's new paragraph matches neither old one, so y-tiptap
        // updates the first in place and deletes the rest.
        setParagraphText(first, head + edit.text + tail);
        if (to.paragraph > from.paragraph) {
          prompt.fragment.delete(
            from.paragraph + 1,
            to.paragraph - from.paragraph
          );
        }
      });
      return;
    }
    case "enter": {
      const { paragraph: index, offset } = edit.at;
      const paragraph = paragraphAt(prompt, index);
      const text = paragraphText(paragraph);
      stroke(() => {
        // A split at either end keeps the old paragraph's content whole, so
        // y-tiptap inserts an empty paragraph beside it.
        if (offset === text.length) {
          prompt.fragment.insert(index + 1, [paragraphOf("")]);
        } else if (offset === 0) {
          prompt.fragment.insert(index, [paragraphOf("")]);
        } else {
          setParagraphText(paragraph, text.slice(0, offset));
          prompt.fragment.insert(index + 1, [paragraphOf(text.slice(offset))]);
        }
      });
      return;
    }
    case "join":
      stroke(() => joinParagraphs(prompt, edit.paragraph));
      return;
    default:
      throw new Error("unknown edit");
  }
}

/** A write from outside undo, to another type in the same document. */
function applyUntracked(
  prompt: Prompt,
  op: Extract<Op, { kind: "untracked" }>
): void {
  prompt.doc.transact(() => {
    if (op.target === "name") {
      prompt.node.set("name", op.text);
      return;
    }
    const paragraph = paragraphs(prompt.other)[0];
    if (paragraph !== undefined) {
      const text = paragraphText(paragraph);
      setParagraphText(paragraph, op.text + text.slice(op.text.length));
    }
  }, LOCAL_ORIGIN);
}

/** The canvas history's `applyOne`: undoes or redoes the top item alone. */
function applyOne(prompt: Prompt, direction: "undo" | "redo"): boolean {
  const { um } = prompt;
  const key = direction === "undo" ? "undoStack" : "redoStack";
  const top = um[key].pop();
  if (top === undefined) {
    return false;
  }
  const below = um[key];
  let changed = false;
  const onPopped = (event: {
    changedParentTypes: ReadonlyMap<unknown, unknown>;
  }): void => {
    changed = event.changedParentTypes.has(prompt.scope);
  };
  um[key] = [top];
  um.on("stack-item-popped", onPopped);
  try {
    if (direction === "undo") {
      um.undo();
    } else {
      um.redo();
    }
  } finally {
    um.off("stack-item-popped", onPopped);
    um[key] = [...below, ...um[key]];
    um.currStackItem = null;
  }
  return changed;
}

/** The canvas history's `neutralise`: drops a step that ended where it began. */
function neutralise(prompt: Prompt): void {
  const { um } = prompt;
  const top = um.undoStack.pop();
  if (top === undefined) {
    return;
  }
  const below = um.undoStack;
  const redoBefore = um.redoStack.length;
  um.undoStack = [top];
  try {
    um.undo();
  } finally {
    um.undoStack = [...below, ...um.undoStack];
    um.currStackItem = null;
    if (um.redoStack.length > redoBefore) {
      um.redoStack.pop();
    }
  }
  um.stopCapturing();
}

/**
 * Runs ops against the snapshot oracle. Each stack entry holds the text the
 * prompt must read after that entry is undone or redone. Returns the first
 * mismatch, or null.
 */
function createSession(initial: readonly string[]) {
  const prompt = createPrompt(initial);
  const undo: string[] = [];
  let redo: string[] = [];
  // Whether the item on top is the step the next edit may join.
  let capturing = false;

  const stacksMatch = (): string | null =>
    prompt.um.undoStack.length === undo.length &&
    prompt.um.redoStack.length === redo.length
      ? null
      : `stacks ${prompt.um.undoStack.length}/${prompt.um.redoStack.length}, expected ${undo.length}/${redo.length}`;

  const pop = (direction: "undo" | "redo"): string | null => {
    const entries = direction === "undo" ? undo : redo;
    const opposite = direction === "undo" ? redo : undo;
    capturing = false;
    prompt.um.stopCapturing();
    for (;;) {
      const expected = entries.pop();
      if (expected === undefined) {
        return `${direction} with an empty stack`;
      }
      const before = render(prompt.fragment);
      if (applyOne(prompt, direction)) {
        const got = render(prompt.fragment);
        if (got !== expected) {
          return `${direction} gave ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`;
        }
        opposite.push(before);
        return null;
      }
      // A dead item: the history skips it, which is right only if its step
      // left the text as it was.
      if (expected !== before) {
        return `${direction} changed nothing at ${JSON.stringify(before)}, expected ${JSON.stringify(expected)}`;
      }
    }
  };

  /**
   * One keystroke, and the history's bookkeeping after it: a new item takes
   * the text from before the keystroke; an item back at its start is
   * neutralised, and the next keystroke starts a new one.
   */
  const stroke = (write: () => void): string | null => {
    const before = render(prompt.fragment);
    if (!capturing) {
      prompt.um.stopCapturing();
    }
    let added = 0;
    let updated = 0;
    const onAdded = (): void => {
      added += 1;
    };
    const onUpdated = (): void => {
      updated += 1;
    };
    prompt.um.on("stack-item-added", onAdded);
    prompt.um.on("stack-item-updated", onUpdated);
    try {
      keystroke(prompt, write);
    } finally {
      prompt.um.off("stack-item-added", onAdded);
      prompt.um.off("stack-item-updated", onUpdated);
    }
    if (added + updated === 0) {
      // Typing over a selection the same text: y-tiptap's diff writes nothing.
      return null;
    }
    if (added + updated !== 1) {
      return `a keystroke added ${added} and updated ${updated} items`;
    }
    if (added === 1) {
      undo.push(before);
    }
    redo = [];
    capturing = true;
    const current = render(prompt.fragment);
    if (current === undo.at(-1)) {
      neutralise(prompt);
      undo.pop();
      capturing = false;
      const after = render(prompt.fragment);
      if (after !== current) {
        return `neutralising changed ${JSON.stringify(current)} to ${JSON.stringify(after)}`;
      }
    }
    return null;
  };

  const run = (op: Op): string | null => {
    if (op.kind === "undo" || op.kind === "redo") {
      return pop(op.kind) ?? stacksMatch();
    }
    if (op.kind === "untracked") {
      const before = render(prompt.fragment);
      applyUntracked(prompt, op);
      const after = render(prompt.fragment);
      if (after !== before) {
        return `an untracked write changed the prompt to ${JSON.stringify(after)}`;
      }
      return stacksMatch();
    }
    if (op.pause) {
      capturing = false;
    }
    let failure: string | null = null;
    applyEdit(prompt, op, (write) => {
      if (failure === null) {
        failure = stroke(write);
      }
    });
    return failure ?? stacksMatch();
  };

  return {
    prompt,
    run,
    undoDepth: () => undo.length,
    redoDepth: () => redo.length,
  };
}

function runOps(
  initial: readonly string[],
  ops: readonly Op[]
): { failure: string | null; text: string } {
  const session = createSession(initial);
  for (const [index, op] of ops.entries()) {
    const failure = session.run(op);
    if (failure !== null) {
      return {
        failure: `op ${index} (${op.kind}): ${failure}`,
        text: render(session.prompt.fragment),
      };
    }
  }
  return { failure: null, text: render(session.prompt.fragment) };
}

/**
 * mulberry32, as uikit's `CanvasTheme/mulberry32.ts`: a seeded generator, so a
 * failure replays from its seed.
 */
function createRandom(seed: number): {
  next: () => number;
  int: (below: number) => number;
  pick: <T>(items: readonly T[]) => T;
} {
  // biome-ignore lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing.
  let state = seed >>> 0;
  const next = (): number => {
    /* biome-ignore-start lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing. */
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
    /* biome-ignore-end lint/suspicious/noBitwiseOperators: PRNGs are defined in terms of 32-bit mixing. */
  };
  const int = (below: number): number => Math.floor(next() * below);
  function pick<T>(items: readonly T[]): T {
    const item = items[int(items.length)];
    if (item === undefined) {
      throw new Error("pick from an empty list");
    }
    return item;
  }
  return { next, int, pick };
}

const INITIAL = ["Make a long shot", "of the harbour at dawn"];
const UNTRACKED_TARGETS: readonly ("name" | "systemPrompt")[] = [
  "name",
  "systemPrompt",
];
/** Repeated letters make y-tiptap's diff land away from the caret, as it does. */
const TYPED = ["a", "b", " ", "X", "Y", "-", "ab", "aa", "XYZ"];

function randomCaret(
  random: ReturnType<typeof createRandom>,
  current: readonly string[]
): Caret {
  const paragraph = random.int(current.length);
  const length = current[paragraph]?.length ?? 0;
  return { paragraph, offset: random.int(length + 1) };
}

function randomEdit(
  random: ReturnType<typeof createRandom>,
  current: readonly string[]
): Edit {
  const roll = random.next();
  const at = randomCaret(random, current);
  if (roll < 0.3) {
    return { kind: "type", at, text: random.pick(TYPED) };
  }
  if (roll < 0.5) {
    if (at.offset === 0 && at.paragraph === 0) {
      return { kind: "type", at, text: random.pick(TYPED) };
    }
    return { kind: "backspace", at, count: 1 + random.int(4) };
  }
  if (roll < 0.7) {
    const end = randomCaret(random, current);
    const [from, to] =
      end.paragraph < at.paragraph ||
      (end.paragraph === at.paragraph && end.offset < at.offset)
        ? [end, at]
        : [at, end];
    return { kind: "replace", from, to, text: random.pick(TYPED) };
  }
  if (roll < 0.85 || current.length < 2) {
    return { kind: "enter", at };
  }
  return { kind: "join", paragraph: random.int(current.length - 1) };
}

/** One random session; returns a failure naming its seed and ops, or null. */
function runRandomSession(seed: number): string | null {
  const random = createRandom(seed);
  const session = createSession(INITIAL);
  const log: Op[] = [];
  let lastWasEdit = false;
  for (let step = 0; step < STEPS; step += 1) {
    if (random.next() < 0.25) {
      const op: Op = {
        kind: "untracked",
        target: random.pick(UNTRACKED_TARGETS),
        text: random.pick(TYPED),
      };
      log.push(op);
      const failure = session.run(op);
      if (failure !== null) {
        return `seed ${seed}, step ${step}: ${failure}\n  ops ${JSON.stringify(log)}`;
      }
    }
    const roll = random.next();
    let op: Op;
    if (roll < 0.2 && session.undoDepth() > 0) {
      op = { kind: "undo" };
    } else if (roll < 0.35 && session.redoDepth() > 0) {
      op = { kind: "redo" };
    } else {
      const edit = randomEdit(random, texts(session.prompt.fragment));
      op = { ...edit, pause: !lastWasEdit || random.next() < 0.5 };
    }
    lastWasEdit = op.kind !== "undo" && op.kind !== "redo";
    log.push(op);
    const failure = session.run(op);
    if (failure !== null) {
      return `seed ${seed}, step ${step}: ${failure}\n  ops ${JSON.stringify(log)}`;
    }
  }
  return null;
}

describe("the text-undo gate", () => {
  test("pass 6's minimal reproduction ends at abc, not abcY", () => {
    const result = runOps(
      ["abc"],
      [
        {
          kind: "type",
          at: { paragraph: 0, offset: 3 },
          text: "XY",
          pause: true,
        },
        {
          kind: "backspace",
          at: { paragraph: 0, offset: 5 },
          count: 2,
          pause: true,
        },
        { kind: "undo" },
        {
          kind: "type",
          at: { paragraph: 0, offset: 4 },
          text: "-",
          pause: true,
        },
        { kind: "undo" },
        { kind: "undo" },
      ]
    );
    expect(result).toEqual({ failure: null, text: "abc" });
  });

  test('pass 6\'s "Make a lo" session ends at the prompt it started from', () => {
    const result = runOps(
      ["Make a "],
      [
        {
          kind: "type",
          at: { paragraph: 0, offset: 7 },
          text: "hello",
          pause: true,
        },
        {
          kind: "backspace",
          at: { paragraph: 0, offset: 12 },
          count: 5,
          pause: true,
        },
        { kind: "undo" },
        {
          kind: "type",
          at: { paragraph: 0, offset: 10 },
          text: "!",
          pause: true,
        },
        { kind: "undo" },
        { kind: "undo" },
      ]
    );
    expect(result).toEqual({ failure: null, text: "Make a " });
  });

  test("undo of a join puts a restored run's characters back in order", () => {
    const result = runOps(INITIAL, [
      { kind: "enter", at: { paragraph: 1, offset: 6 }, pause: true },
      { kind: "undo" },
      { kind: "redo" },
      { kind: "undo" },
      {
        kind: "type",
        at: { paragraph: 1, offset: 20 },
        text: "aa",
        pause: true,
      },
      {
        kind: "type",
        at: { paragraph: 1, offset: 24 },
        text: "Y",
        pause: true,
      },
      { kind: "join", paragraph: 0, pause: true },
      { kind: "undo" },
    ]);
    expect(result).toEqual({
      failure: null,
      text: "Make a long shot¶of the harbour at daaawnY",
    });
  });

  test("undo into a restored paragraph lands after text another undo brought back", () => {
    const result = runOps(INITIAL, [
      {
        kind: "backspace",
        at: { paragraph: 1, offset: 3 },
        count: 1,
        pause: true,
      },
      {
        kind: "replace",
        from: { paragraph: 0, offset: 14 },
        to: { paragraph: 1, offset: 5 },
        text: "X",
        pause: true,
      },
      { kind: "undo" },
      {
        kind: "backspace",
        at: { paragraph: 1, offset: 5 },
        count: 4,
        pause: true,
      },
      { kind: "undo" },
      { kind: "undo" },
    ]);
    expect(result).toEqual({
      failure: null,
      text: "Make a long shot¶of the harbour at dawn",
    });
  });

  for (let slice = 0; slice < SLICES; slice += 1) {
    const first = 1 + (slice * SESSIONS) / SLICES;
    const last = ((slice + 1) * SESSIONS) / SLICES;
    test(`random sessions ${first}–${last}: every undo and redo returns to its snapshot`, () => {
      const failures: string[] = [];
      for (let seed = first; seed <= last; seed += 1) {
        const failure = runRandomSession(seed);
        if (failure !== null) {
          failures.push(failure);
        }
      }
      if (failures.length > 0) {
        console.error(
          `${failures.length} of ${last - first + 1} sessions failed; first:\n${failures.slice(0, 3).join("\n")}`
        );
      }
      expect(failures.map((failure) => failure.split("\n")[0])).toEqual([]);
    });
  }
});

describe("text undo keeps writes from outside undo (Decisions, row 8)", () => {
  test("typing, an untracked insert in the same prompt, then undo leaves exactly the untracked text", () => {
    const prompt = createPrompt(["Make a "]);
    const paragraph = paragraphAt(prompt, 0);
    for (const char of "cat") {
      const text = paragraphText(paragraph);
      keystroke(prompt, () => setParagraphText(paragraph, text + char));
    }
    prompt.doc.transact(
      () => setParagraphText(paragraph, `Wide. ${paragraphText(paragraph)}`),
      LOCAL_ORIGIN
    );
    expect(render(prompt.fragment)).toBe("Wide. Make a cat");

    prompt.um.undo();

    expect(render(prompt.fragment)).toBe("Wide. Make a ");
  });

  test("an untracked insert that merges into text a paragraph undo restored survives the undo of that text", () => {
    const prompt = createPrompt(["Wide.", "Make a "]);
    const lower = paragraphAt(prompt, 1);
    keystroke(prompt, () => setParagraphText(lower, "Make a cat"));
    prompt.um.stopCapturing();
    keystroke(prompt, () => joinParagraphs(prompt, 0));
    prompt.um.undo();
    expect(texts(prompt.fragment)).toEqual(["Wide.", "Make a cat"]);
    // The undo rebuilt the paragraph as one run, "Make a cat". A write from
    // this device right after it merges into that run.
    const restored = paragraphAt(prompt, 1);
    prompt.doc.transact(
      () => setParagraphText(restored, "Make a cat!"),
      LOCAL_ORIGIN
    );

    prompt.um.undo();

    expect(texts(prompt.fragment)).toEqual(["Wide.", "Make a !"]);
  });
});
