import { expect, test } from "bun:test";
import {
  createContractRegistry,
  REVIEWED_CONTRACTS,
  type RoutingOperation,
} from "@splayflo/models";
import { supportsMuseAction } from "./supportsMuseAction";

const registry = await createContractRegistry(REVIEWED_CONTRACTS);
function read(id: string, operationId: string): RoutingOperation {
  const operation = registry
    .lookupApprovedModel(id)
    ?.operations.find((o) => o.operationId === operationId);
  if (!operation) {
    throw new Error("Missing reviewed fixture");
  }
  return operation;
}

test("single-turn image prompts require message images, text output and an executable route", () => {
  const vision = read("openrouter:openai/gpt-6-luna", "text-generation");
  const text = read("vercel:alibaba/qwen3.7-flash", "text-generation");
  expect(supportsMuseAction(vision, "findObjects")).toBe(true);
  expect(supportsMuseAction(text, "findObjects")).toBe(false);
  expect(
    supportsMuseAction(
      read("kie:minimax-h3-image", "image-references"),
      "findObjects"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      { ...vision, selectionPolicy: { outputs: [] } },
      "findObjects"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      {
        ...vision,
        output: { datatype: "image", decoder: { id: "sdk-image", version: 1 } },
      },
      "findObjects"
    )
  ).toBe(false);
});

test("naming requires system context, 24 tokens and explicit reasoning off for images", () => {
  const text = read(
    "openrouter:meta-llama/llama-3.1-8b-instruct",
    "text-generation"
  );
  const image = read("vercel:openai/gpt-6-luna", "text-generation");
  expect(supportsMuseAction(text, "nameText")).toBe(true);
  expect(supportsMuseAction(image, "nameImage")).toBe(true);
  expect(
    supportsMuseAction(
      {
        ...text,
        settings: {
          maxOutputTokens: { ...text.settings.maxOutputTokens, maximum: 23 },
        },
      },
      "nameText"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      {
        ...image,
        settings: {
          ...image.settings,
          effort: { ...image.settings.effort, values: ["high"] },
        },
      },
      "nameImage"
    )
  ).toBe(false);
});

test("Replace needs an ordered marked source and a matching native output setting", () => {
  const edit = read("kie:nano-banana-2-1", "image-references");
  expect(supportsMuseAction(edit, "replace")).toBe(true);
  expect(
    supportsMuseAction(read(edit.modelRef, "image-generation"), "replace")
  ).toBe(false);
  expect(
    supportsMuseAction(
      read("openrouter:meta/muse-image", "image-references"),
      "replace"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      read("fal:meta/muse-image", "image-references"),
      "replace"
    )
  ).toBe(true);
  const input = edit.inputs.references;
  const limits = edit.constraints.references;
  if (!(input && limits) || edit.textPolicy.kind !== "prompt") {
    throw new Error("Missing reference input");
  }
  expect(
    supportsMuseAction(
      {
        ...edit,
        strategy: { id: "reference-images", version: 1 },
        textPolicy: edit.textPolicy,
        inputs: { references: { ...input, minCount: 2 } },
      },
      "replace"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      {
        ...edit,
        constraints: {
          ...edit.constraints,
          references: {
            ...limits,
            host: { mimeTypes: { kind: "known", value: ["image/webp"] } },
          },
        },
      },
      "replace"
    )
  ).toBe(false);
});

test("Replace only advertises image facts and size controls the editor can supply", () => {
  const qwen = read("fal:alibaba/qwen-image-3", "image-references");
  const grok = read("fal:xai/grok-imagine-image/v2.0", "image-references");
  expect(qwen.constraints.references?.provider.alpha).toBe("forbidden");
  expect(grok.settings.resolution?.values).toEqual(["1k", "2k"]);
  expect(supportsMuseAction(qwen, "replace")).toBe(false);
  expect(supportsMuseAction(grok, "replace")).toBe(false);

  const kie = read("kie:nano-banana-2-1", "image-references");
  const limits = kie.constraints.references;
  if (!limits) {
    throw new Error("Missing Kie reference constraints");
  }
  expect(
    supportsMuseAction(
      {
        ...kie,
        constraints: {
          ...kie.constraints,
          references: { ...limits, host: { alpha: "forbidden" } },
        },
      },
      "replace"
    )
  ).toBe(false);
  expect(
    supportsMuseAction(
      {
        ...kie,
        settings: {
          ...kie.settings,
          imageSize: { ...kie.settings.imageSize, values: [] },
        },
      },
      "replace"
    )
  ).toBe(false);
  const tiered = read("fal:microsoft/mai-image-2.7", "image-references");
  expect(supportsMuseAction(tiered, "replace")).toBe(true);
  expect(
    supportsMuseAction(
      {
        ...tiered,
        settings: {
          imageResolution: tiered.settings.imageResolution,
          outputFormat: tiered.settings.outputFormat,
        },
      },
      "replace"
    )
  ).toBe(false);
});
