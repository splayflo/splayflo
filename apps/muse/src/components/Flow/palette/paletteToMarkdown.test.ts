import { expect, test } from "bun:test";
import { paletteToMarkdown } from "./paletteToMarkdown";

test("provides an ordered Markdown list of codes and an empty value for no colors", () => {
  expect(paletteToMarkdown(["#0F005A", "#FFFFFF"])).toBe(
    "- `#0F005A`\n- `#FFFFFF`"
  );
  expect(paletteToMarkdown([])).toBe("");
});
