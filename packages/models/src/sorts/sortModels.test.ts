import { expect, test } from "bun:test";
import { DEFAULT_IMAGE_MODEL_ID } from "../constants";
import { approvedFallbackModels } from "../contracts/catalog/approvedFallbackModels";
import { sortModels } from "./sortModels";

test("unavailable rows stay visible after selectable models, preserving pins and the requested sort in each group", () => {
  const kie = "kie:nano-banana-2-1";
  const minimax = "kie:minimax-h3-image";
  const other = "fal:openai/gpt-image-2.6/flare";
  const pinned = DEFAULT_IMAGE_MODEL_ID;
  const ids = [pinned, kie, minimax, other];
  const rows = approvedFallbackModels().filter((model) =>
    ids.includes(model.id)
  );
  const disabled = new Set([pinned, other]);
  expect(sortModels(rows, "name-a-z", disabled).map((m) => m.id)).toEqual([
    minimax,
    kie,
    pinned,
    other,
  ]);
  expect(sortModels(rows, "name-z-a", disabled).map((m) => m.id)).toEqual([
    kie,
    minimax,
    pinned,
    other,
  ]);
  expect(sortModels(rows, "newest")[0]?.id).toBe(pinned);
  expect(sortModels(rows, "newest", new Set(ids))[0]?.id).toBe(pinned);
});
