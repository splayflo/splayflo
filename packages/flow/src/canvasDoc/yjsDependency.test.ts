import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { loadDoc } from "@splayflo/sync";
import * as Document from "@splayflo/sync/document";
import * as Y from "yjs";

const REPO = join(import.meta.dir, "..", "..", "..", "..");

/** Every lockfile entry that resolves `name` to a version: one per installed copy. */
function resolvedCopies(lock: string, name: string): string[] {
  const pattern = new RegExp(`\\["${name.replace("/", "\\/")}@([^"]+)"`, "g");
  return [...lock.matchAll(pattern)].map((match) => match[1] ?? "");
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return entry === "node_modules" ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)
      ? [path]
      : [];
  });
}

/** A value import of yjs or y-tiptap; `import type` is allowed anywhere. */
const VALUE_IMPORT =
  /^import\s+(?!type\b)[^;]*from\s+["'](?:yjs|@tiptap\/y-tiptap)["']/m;
const ALLOWED = [
  "packages/flow/src/canvasDoc/",
  "packages/flow/src/canvasHistory/",
  "packages/uikit/src/components/MarkdownEditor/",
  // Sync encodes shared documents in both the editor and the server.
  "packages/sync/src/",
  "packages/flow/src/storage/synced/",
  "apps/server/src/domains/muse/sync/",
];

function catalogVersion(name: string): string {
  const catalog: unknown = JSON.parse(
    readFileSync(join(REPO, "package.json"), "utf8")
  ).catalog;
  const pinned =
    typeof catalog === "object" && catalog !== null && name in catalog
      ? Reflect.get(catalog, name)
      : undefined;
  return String(pinned);
}

describe("the yjs and y-tiptap dependencies", () => {
  test("the editor recognizes maps and XML restored through the sync package", () => {
    const doc = new Document.Doc();
    const node = new Document.Map();
    doc.getMap("nodes").set("title", node);
    const text = new Document.XmlFragment();
    node.set("content", text);
    text.insert(0, [new Document.XmlText("Sketch")]);
    const copy = loadDoc("canvas", [Document.encodeStateAsUpdate(doc)]);
    try {
      expect(copy).toBeInstanceOf(Y.Doc);
      const restored = copy.getMap("nodes").get("title");
      if (!(restored instanceof Y.Map)) {
        throw new Error("Editor cannot read the restored node");
      }
      const content = restored.get("content");
      expect(content).toBeInstanceOf(Y.XmlFragment);
      expect(content).toBeInstanceOf(Document.AbstractType);
      expect(String(content)).toBe("Sketch");
      expect(Document.encodeStateVector(copy)).toEqual(
        Y.encodeStateVector(doc)
      );
    } finally {
      doc.destroy();
      copy.destroy();
    }
  });

  // y-tiptap's `instanceof` checks fail across two copies of yjs, and its
  // `ySyncPluginKey` must be one object for packages/flow and packages/uikit.
  // y-protocols and lib0 frame the sync exchange (@splayflo/sync): the
  // server and editor must read one format.
  test.each([
    "yjs",
    "@tiptap/y-tiptap",
    "y-protocols",
    "lib0",
  ])("bun.lock resolves exactly one copy of %s, at the catalog version", (name) => {
    const lock = readFileSync(join(REPO, "bun.lock"), "utf8");
    expect(resolvedCopies(lock, name)).toEqual([catalogVersion(name)]);
  });

  test("only the allowed places import their values", () => {
    const offenders = ["packages", "apps"]
      .flatMap((root) => sourceFiles(join(REPO, root)))
      .map((path) => relative(REPO, path))
      .filter((path) => !ALLOWED.some((prefix) => path.startsWith(prefix)))
      .filter((path) =>
        VALUE_IMPORT.test(readFileSync(join(REPO, path), "utf8"))
      );
    expect(offenders).toEqual([]);
  });
});
