import { expect, test } from "bun:test";
import { join } from "node:path";

test("the server can convert prompts without bundling the browser reference picker", async () => {
  const result = await Bun.build({
    entrypoints: [join(import.meta.dir, "canvasDomain.ts")],
    target: "bun",
    metafile: true,
  });
  if (!result.metafile) throw new Error("Missing bundle inputs");
  const sources = Object.keys(result.metafile.inputs).map((path) =>
    path.replaceAll("\\", "/")
  );
  expect(sources.some((path) => path.endsWith("/promptReferenceNode.ts"))).toBe(
    true
  );
  expect(
    sources.filter(
      (path) =>
        path.endsWith("/PromptReferenceChip.tsx") ||
        path.includes("node_modules/@tiptap/react/") ||
        path.includes("node_modules/@radix-ui/react-popover/")
    )
  ).toEqual([]);
});
