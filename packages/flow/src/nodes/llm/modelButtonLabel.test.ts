import { expect, test } from "bun:test";
import { approvedFallbackModels } from "@splayflo/models";
import { modelButtonLabel } from "./modelButtonLabel";

const kie = "kie:nano-banana-2-1";
const fal = "fal:google/nano-banana-2.1";
const models = approvedFallbackModels().filter(
  ({ id }) => id === kie || id === fal
);

test("two services offering the same model remain distinguishable on a closed card", () => {
  expect(modelButtonLabel(kie, models)).toBe("Kie.ai · Nano Banana 2.1");
  expect(modelButtonLabel(fal, models)).toBe("fal · Nano Banana 2.1");
});

test("unknown, incomplete and conflicting labels preserve the original choice", () => {
  const row = models.find(({ id }) => id === kie);
  if (!row) {
    throw new Error("Missing editor fixture");
  }
  expect(
    modelButtonLabel("legacy-choice", [{ ...row, id: "legacy-choice" }])
  ).toBe("legacy-choice");
  expect(modelButtonLabel(kie, [])).toBe(kie);
  expect(modelButtonLabel(kie, [{ ...row, host: "fal" }])).toBe(kie);
  expect(modelButtonLabel(kie, [{ ...row, name: "   " }])).toBe(kie);
  expect(modelButtonLabel(kie, [{ ...row, name: kie }])).toBe(kie);
});
