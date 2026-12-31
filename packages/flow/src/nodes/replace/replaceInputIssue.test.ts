import { expect, test } from "bun:test";
import { findMuseAction } from "@/nodes/llm/findMuseAction";
import { INPUTS, replaceCatalog, SETUP, SOURCE } from "./fixtures";
import { planReplacement } from "./planReplacement";
import { replaceInputIssue } from "./replaceInputIssue";

test("a Kie editor cannot match WebP even though the finder can inspect it", () => {
  const models = replaceCatalog("kie:nano-banana-2-1");
  const editor = findMuseAction(models, "replace");
  const finder = findMuseAction(models, "findObjects");
  const planned = planReplacement(SETUP, INPUTS);
  if (!(editor && finder && planned.ok)) {
    throw new Error("Missing fixture");
  }
  const webp = { ...SOURCE, mime: "image/webp" };
  expect(replaceInputIssue(editor.operation, webp)).toContain("WEBP");
  expect(replaceInputIssue(finder.operation, webp)).toBeUndefined();
  expect(
    replaceInputIssue(editor.operation, SOURCE, planned.plan)
  ).toBeUndefined();
  expect(
    replaceInputIssue(editor.operation, SOURCE, planned.plan, {
      value: "stale",
    })
  ).toContain("resolution");
  expect(
    replaceInputIssue(finder.operation, { ...SOURCE, size: 100 * 1024 * 1024 })
  ).toContain("Source image");
  expect(
    replaceInputIssue(editor.operation, SOURCE, {
      ...planned.plan,
      references: [{ ...SOURCE, size: 100 * 1024 * 1024 }],
    })
  ).toContain("reference");
});
