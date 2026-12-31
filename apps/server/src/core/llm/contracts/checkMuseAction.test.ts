import { expect, test } from "bun:test";
import type { SubmissionManifest } from "@splayflo/wire";
import { catalogGrant } from "./catalogGrant";
import { checkMuseAction } from "./checkMuseAction";

test("Replace enforces matching bytes and size controls on the chosen operation", async () => {
  const { registry } = await catalogGrant();
  const modelRef = "fal:microsoft/mai-image-2.7/flash";
  const operationId = "image-references";
  const operation = registry
    .lookupApprovedModel(modelRef)
    ?.operations.find((o) => o.operationId === operationId);
  if (!operation) {
    throw new Error("Missing image editor");
  }
  const manifest: SubmissionManifest = {
    version: 2,
    action: "replace",
    modelRef,
    operationId,
    contract: operation.contract,
    mock: true,
    outputModality: "image",
    inputs: [
      {
        kind: "text",
        origin: "user",
        inputKey: "prompt",
        text: "Replace the sky.",
        role: "prompt",
      },
      {
        kind: "image",
        inputKey: "replace:0",
        fileIndex: 0,
        role: "references",
      },
    ],
    settings: [{ key: "outputFormat", value: "png", origin: "explicit" }],
  };
  const marked = {
    dataUrl: "data:image/png;base64,AA==",
    sha256: "digest",
    mime: "image/png",
    bytes: 1,
    width: 1,
    height: 1,
  };
  const files = new Map([[0, marked]]);
  expect(checkMuseAction(registry, manifest, files)).toBeUndefined();
  // Agent preparation runs before file inspection. Reject stale or impossible plans there too.
  expect(
    checkMuseAction(registry, {
      ...manifest,
      contract: { ...operation.contract, revision: 0 },
    })
  ).toBeDefined();
  expect(
    checkMuseAction(registry, {
      ...manifest,
      settings: [{ key: "outputFormat", origin: "explicit", value: "tiff" }],
    })
  ).toBeDefined();
  expect(
    checkMuseAction(
      registry,
      manifest,
      new Map([[0, { ...marked, mime: "image/webp" }]])
    )
  ).toBeDefined();
  for (const key of ["imageResolution", "quality"]) {
    expect(
      checkMuseAction(
        registry,
        {
          ...manifest,
          settings: [
            ...manifest.settings,
            { key, value: "1K", origin: "explicit" },
          ],
        },
        files
      )
    ).toBeDefined();
  }
  expect(
    checkMuseAction(
      registry,
      { ...manifest, operationId: "image-generation" },
      files
    )
  ).toBeDefined();
  expect(
    checkMuseAction(registry, { ...manifest, settings: [] }, files)
  ).toBeDefined();
  expect(
    checkMuseAction(
      registry,
      { ...manifest, inputs: manifest.inputs.slice(0, 1) },
      files
    )
  ).toBeDefined();
});
