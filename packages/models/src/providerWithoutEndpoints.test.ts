import { expect, test } from "bun:test";
import { HOST_IDS } from "./constants";
import {
  PROVIDER_DIRECTORY,
  providerWithoutEndpoints,
} from "./providerWithoutEndpoints";
import { parseModelRef } from "./refs/parseModelRef";
import type { HostId } from "./types";

test("the directory lists each supported host once plus OpenAI direct without endpoints", () => {
  expect(PROVIDER_DIRECTORY.map((provider) => provider.label)).toEqual([
    "Kie.ai",
    "Vercel",
    "OpenRouter",
    "fal",
    "Anthropic",
    "OpenAI",
  ]);
  expect(
    PROVIDER_DIRECTORY.filter((provider) => provider.kind === "host")
      .map((provider) => provider.id)
      .sort()
  ).toEqual([...HOST_IDS].sort());
  expect(parseModelRef("openai:example")).toBeUndefined();
  for (const id of [
    "openai",
    "openai:",
    "openai:example",
    " OpenAI:example ",
  ]) {
    expect(providerWithoutEndpoints(id)).toMatchObject({
      id: "openai",
      kind: "catalog-only",
      label: "OpenAI",
    });
  }
});

test("hosted OpenAI models and older model IDs keep their original meaning", () => {
  for (const host of ["vercel", "openrouter", "fal"] satisfies HostId[]) {
    const ref = `${host}:openai/example`;
    expect(providerWithoutEndpoints(ref)).toBeUndefined();
    expect(parseModelRef(ref)).toEqual({ host, modelId: "openai/example" });
  }
  for (const id of [
    "openai/example",
    "openai/example:variant",
    "openai-other:example",
    "anthropic",
  ]) {
    expect(providerWithoutEndpoints(id)).toBeUndefined();
  }
});
