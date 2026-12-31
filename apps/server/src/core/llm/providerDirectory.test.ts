import { afterEach, expect, test } from "bun:test";
import { createContractRegistry } from "@splayflo/models";
import { mockProvider } from "@/core/llm/adapters/mock";
import { admitOperation } from "@/core/llm/contracts/admitOperation";
import { decodeSubmissionManifest } from "@/core/llm/contracts/decodeSubmissionManifest";
import example from "@/core/llm/contracts/fixtures/marigoldSubmission.json";
import { translateV1MediaSubmit } from "@/core/llm/contracts/legacy/translateV1MediaSubmit";
import { translateV1TextSubmit } from "@/core/llm/contracts/legacy/translateV1TextSubmit";
import {
  registerProvider,
  resetProviders,
  resolveProviderId,
  setActiveProviderId,
} from "./provider";
import { resolveModelRef } from "./resolveModelRef";

const reason = "Muse has no direct OpenAI models yet.";
afterEach(resetProviders);

test("OpenAI direct explains why it cannot be selected as the server adapter", () => {
  expect(() => resolveProviderId("openai")).toThrow(reason);
  expect(resolveProviderId("gateway")).toBe("gateway");
  expect(() => resolveProviderId("missing")).toThrow("Unknown LLM_PROVIDER");
});

test("OpenAI direct never falls through to a legacy host or a mock", () => {
  registerProvider(mockProvider);
  registerProvider({ ...mockProvider, id: "gateway" });
  setActiveProviderId("gateway");
  for (const mock of [false, true]) {
    expect(resolveModelRef("openai:example", mock)).toMatchObject({
      ok: false,
      status: 400,
      error: expect.stringContaining(reason),
    });
  }
  expect(resolveModelRef("openai/example", false)).toMatchObject({
    ok: true,
    modelId: "openai/example",
    provider: { id: "gateway" },
  });
  expect(resolveModelRef("vercel:openai/example", true)).toMatchObject({
    ok: true,
    modelId: "openai/example",
    provider: { id: "mock" },
  });
});

test("legacy text, image and video requests explain the unavailable OpenAI route", async () => {
  const registry = await createContractRegistry([]);
  const request = {
    fields: { model: "openai:example", prompt: "Example" },
    files: [],
    registry,
  };
  for (const result of [
    translateV1TextSubmit({ ...request, defaultHost: "vercel" }),
    translateV1MediaSubmit({
      ...request,
      defaultHost: "fal",
      modality: "image",
    }),
    translateV1MediaSubmit({
      ...request,
      defaultHost: "kie",
      modality: "video",
    }),
  ]) {
    expect(result).toMatchObject({
      ok: false,
      reason: "legacy_input_unrepresentable",
      error: expect.stringContaining(reason),
    });
  }
});

test("an OpenAI direct manifest is refused before looking for a model contract", async () => {
  const decoded = decodeSubmissionManifest({
    ...example,
    modelRef: "openai:example",
  });
  if (!decoded.ok) {
    throw new Error(decoded.error);
  }
  const result = await admitOperation({
    registry: await createContractRegistry([]),
    manifest: decoded.manifest,
    files: new Map(),
    person: {
      id: "reader",
      email: "reader@example.invalid",
      name: "Reader",
      kind: "person",
      role: "user",
      development: false,
      mockOnly: true,
    },
    hostAvailable: true,
  });
  expect(result).toMatchObject({
    ok: false,
    reason: "invalid_request",
    error: expect.stringContaining(reason),
  });
});
