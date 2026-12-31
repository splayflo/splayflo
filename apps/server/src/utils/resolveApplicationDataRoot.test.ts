import { expect, test } from "bun:test";
import { join } from "node:path";
import { resolveApplicationDataRoot } from "./resolveApplicationDataRoot";

test("source and bundled servers use the same package root for migrations and data", () => {
  const root = join(import.meta.dir, "../..");
  expect(resolveApplicationDataRoot()).toBe(root);
  expect(resolveApplicationDataRoot(join(root, "dist"))).toBe(root);
  expect(resolveApplicationDataRoot("/project/dist/src/utils")).toBe(
    "/project/dist"
  );
});
