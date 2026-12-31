import { afterEach, beforeEach, expect, test } from "bun:test";
import { HOST_IDS, type LlmModality } from "@splayflo/models";
import {
  GENERATION_OUTBOX_CAPABILITY,
  SUNO_AUDIO_CAPABILITY,
  SUNO_AUDIO_HEADER,
} from "@splayflo/wire";
import { DEV_PERSON } from "@/core/auth/constants";
import { setRequestPerson } from "@/core/auth/requestPerson";
import { mockProvider } from "@/core/llm/adapters/mock";
import { HOST_API_KEY_ENV } from "@/core/llm/constants";
import {
  defaultHostId,
  registerProvider,
  resetProviders,
  resolveProviderId,
  setActiveProviderId,
} from "@/core/llm/provider";
import { resolveModelRef } from "@/core/llm/resolveModelRef";
import { createLlmModelsRoute, llmModelsRoute } from "@/core/llm/routes/models";
import { createLlmNameRoute } from "@/core/llm/routes/nameNode";
import type { TextRequest } from "@/core/llm/types";
import {
  agentCard,
  cardDefaults,
} from "@/domains/muse/agentAccess/graph/agentCatalog";
import { tinyPng } from "@/testing/tinyPng";
import { isRecord } from "@/types/typeguards";
import { catalogGrant } from "./catalogGrant";
import { translateV1ImageSubmit } from "./legacy/translateV1ImageSubmit";
import { translateV1TextSubmit } from "./legacy/translateV1TextSubmit";
import {
  museActionCatalog,
  replaceDefault,
  selectAction,
} from "./museActionPolicy";
import { validateMuseInitialModels } from "./museInitialModel";

const { registry } = await catalogGrant();
const text = "openrouter:meta-llama/llama-3.1-8b-instruct";
const vision = "openrouter:openai/gpt-6-luna";
const editor = "kie:nano-banana-2-1";
const keys = [
  "NODE_ENV",
  "MUSE_NAME_TEXT_MODEL",
  "MUSE_NAME_IMAGE_MODEL",
  "MUSE_REPLACE_MODEL",
  "MUSE_FIND_OBJECTS_MODEL",
  "MUSE_TEXT_MODEL",
  "MUSE_CHAT_MODEL",
  "MUSE_IMAGE_MODEL",
  "MUSE_VIDEO_MODEL",
  "MUSE_SOUND_MODEL",
  ...HOST_IDS.map((host) => HOST_API_KEY_ENV[host]),
];
const saved = new Map(keys.map((key) => [key, process.env[key]]));
const calls: { host: string; input: TextRequest }[] = [];
const records: unknown[] = [];
const names = createLlmNameRoute({
  usage: {
    record: (record) => records.push(record),
    upsertJob: () => "inserted",
  },
});
beforeEach(() => {
  for (const key of keys) {
    Reflect.deleteProperty(process.env, key);
  }
  process.env.NODE_ENV = "production"; // Disk catalog cache stays off.
  calls.length = records.length = 0;
  resetProviders();
  for (const id of ["gateway", "openrouter", "mock", "kie", "fal"] satisfies (
    | "gateway"
    | "openrouter"
    | "mock"
    | "kie"
    | "fal"
  )[]) {
    registerProvider({
      ...mockProvider,
      id,
      async fetchCatalog() {
        return {};
      },
      async generateText(input) {
        calls.push({ host: id, input });
        return { text: "Pine Grove" };
      },
    });
  }
  setActiveProviderId("gateway");
});
afterEach(() => {
  resetProviders();
  for (const [key, value] of saved) {
    if (value === undefined) {
      Reflect.deleteProperty(process.env, key);
    } else {
      process.env[key] = value;
    }
  }
});

async function catalog(
  modality: LlmModality,
  mockOnly = false,
  mock = false,
  audioSession = false
) {
  const request = new Request(
    `http://localhost/api/llm/models?outputModality=${modality}${mock ? "&mock=true" : ""}`
  );
  setRequestPerson(request, { ...DEV_PERSON, mockOnly });
  const route = audioSession
    ? createLlmModelsRoute({
        mode: "server",
        protocol: 1,
        minimumOutboxCapability: GENERATION_OUTBOX_CAPABILITY,
      })
    : llmModelsRoute;
  if (audioSession) {
    request.headers.set(SUNO_AUDIO_HEADER, SUNO_AUDIO_CAPABILITY);
  }
  const response = await route.handle(request);
  const body: unknown = await response.json();
  if (!(isRecord(body) && Array.isArray(body.models))) {
    throw new Error("Missing model catalog");
  }
  const models: unknown[] = body.models;
  function operation(id: string, operationId = "text-generation") {
    const row = models.find((row) => isRecord(row) && row.id === id);
    if (!(isRecord(row) && Array.isArray(row.operationSummaries))) {
      throw new Error("Missing model");
    }
    const summary: unknown = row.operationSummaries.find(
      (item: unknown) => isRecord(item) && item.operationId === operationId
    );
    if (!isRecord(summary)) {
      throw new Error("Missing operation");
    }
    return summary;
  }
  return { response, body, models, operation };
}
test("a mock server offers samples only after the browser explicitly requests them", async () => {
  setActiveProviderId("mock");
  for (const modality of [
    "text",
    "image",
    "video",
    "audio",
    "model",
  ] satisfies LlmModality[]) {
    const live = await catalog(modality);
    const samples = await catalog(modality, false, true);
    for (const answer of [live, samples]) {
      expect(answer.body.providerMode).toBe("mock-only");
      const operations: unknown[] = answer.models.flatMap((model) =>
        isRecord(model) && Array.isArray(model.operationSummaries)
          ? model.operationSummaries
          : []
      );
      expect(operations.length).toBeGreaterThan(0);
      for (const operation of operations) {
        expect(operation).toMatchObject({
          availability:
            answer === live
              ? { state: "unavailable", reason: "route-unavailable" }
              : { state: "available" },
        });
      }
    }
  }
  expect(calls).toHaveLength(0);
});

test("live setup distinguishes no provider from partial configuration and mock requests", async () => {
  process.env.KIE_API_KEY = "   ";
  const empty = await catalog("text");
  expect(empty.body.providerMode).toBe("unconfigured");
  expect(empty.operation(text).availability).toEqual({
    state: "unavailable",
    reason: "host-unconfigured",
  });
  const demo = await catalog("text", false, true);
  expect(demo.body.providerMode).toBe("unconfigured");
  expect(demo.operation(text).availability).toEqual({ state: "available" });
  process.env.OPENROUTER_API_KEY = "test-key";
  const partial = await catalog("text");
  expect(partial.body.providerMode).toBe("configured");
  expect(partial.operation(text).availability).toEqual({ state: "available" });
  expect(partial.operation("vercel:meta/llama-3.1-8b").availability).toEqual({
    state: "unavailable",
    reason: "host-unconfigured",
  });
  setActiveProviderId("mock");
  expect((await catalog("text")).body.providerMode).toBe("mock-only");
  expect(calls).toHaveLength(0);
});

function newCard(kind: string) {
  const card = agentCard(kind);
  if (!card) {
    throw new Error("Missing card");
  }
  return cardDefaults(card);
}

test("Kie alone starts new media cards on supported routes and leaves automatic helpers off", async () => {
  process.env.KIE_API_KEY = "local-fixture";
  setActiveProviderId(resolveProviderId("kie"));
  const image = await catalog("image");
  expect(image.body).toMatchObject({
    // The local launcher previously opened these canvases in mock mode.
    defaultHost: "vercel",
    providerMode: "configured",
    initialModel: editor,
    museActionStatus: {
      nameText: "off",
      nameImage: "off",
      findObjects: "off",
      replace: "configured",
    },
  });
  expect(image.operation(editor, "image-generation").availability).toEqual({
    state: "available",
  });
  expect(image.operation(editor, "image-references").museActions).toEqual({
    replace: "default",
  });
  expect(newCard("replace").modelRef).toBe(editor);
  expect(newCard("llmImage").modelRef).toBe(editor);

  const video = await catalog("video");
  const clip = "kie:grok-imagine-video-1-5-preview";
  expect(video.body.initialModel).toBe(clip);
  expect(newCard("llmVideo").modelRef).toBe(clip);
  expect(video.operation(clip, "video-generation").availability).toEqual({
    state: "available",
  });

  const sound = "kie:ai-music-api/sounds";
  expect((await catalog("audio")).body.initialModel).toBeUndefined();
  const audio = await catalog("audio", false, false, true);
  expect(audio.body.initialModel).toBe(sound);
  expect(newCard("llmAudio").modelRef).toBe(sound);
  expect(audio.operation(sound, "sound-effects").availability).toEqual({
    state: "available",
  });
  expect(
    audio.operation("kie:ai-music-api/generate", "music-generation")
      .availability
  ).toEqual({ state: "available" });
  expect(
    (await catalog("text")).operation("vercel:openai/gpt-6.2-sol").availability
  ).toMatchObject({ reason: "host-unconfigured" });
  expect(resolveModelRef("previous-unspecified-id", false).ok).toBe(false);
  expect(calls).toHaveLength(0);
});

test("the legacy translators never turn a bare model name into Kie", async () => {
  setActiveProviderId("kie");
  process.env.KIE_API_KEY = "local-fixture";
  const legacy = { registry, files: [], defaultHost: defaultHostId() };
  const image = (model: string) =>
    translateV1ImageSubmit({
      ...legacy,
      fields: { model, prompt: "demo" },
    });
  expect(image("nano-banana-2-1").ok).toBe(false);
  expect(image(editor)).toMatchObject({
    ok: true,
    manifest: { modelRef: editor },
  });
  expect(
    translateV1TextSubmit({
      ...legacy,
      fields: { model: "meta/llama-3.1-8b", prompt: "demo" },
    })
  ).toMatchObject({
    ok: true,
    manifest: { modelRef: "vercel:meta/llama-3.1-8b" },
  });
  expect((await catalog("image")).body.defaultHost).toBe("vercel");
  expect(calls).toHaveLength(0);
});

test("Kie can use an explicit Vercel naming model without enabling other helpers", async () => {
  setActiveProviderId("kie");
  process.env.KIE_API_KEY = "local-fixture";
  process.env.AI_GATEWAY_API_KEY = "local-fixture";
  const ref = "vercel:meta/llama-3.1-8b";
  expect((await catalog("text")).body.museActionStatus).toMatchObject({
    nameText: "off",
    nameImage: "off",
    findObjects: "off",
  });
  process.env.MUSE_NAME_TEXT_MODEL = ref;
  const { body, operation } = await catalog("text");
  expect(body.museActionStatus).toMatchObject({
    nameText: "configured",
    nameImage: "off",
    findObjects: "off",
  });
  expect(operation(ref).museActions).toEqual({ nameText: true });
  const request = {
    text: "task",
    modelRef: ref,
    operationId: "text-generation",
    contract: operation(ref).contract,
  };
  expect((await name(request)).status).toBe(200);
  expect(calls).toMatchObject([
    {
      host: "gateway",
      input: { model: "meta/llama-3.1-8b", maxOutputTokens: 24 },
    },
  ]);
  expect(newCard("llmImage").modelRef).toBe(editor);
  Reflect.deleteProperty(process.env, "AI_GATEWAY_API_KEY");
  expect((await name(request)).status).toBe(400);
  expect(calls).toHaveLength(1);
});

test("one media key also works on a standard server and exact operator choices win", async () => {
  expect(newCard("llmImage").modelRef).toBe(
    "fal:microsoft/mai-image-2.7/flash"
  );
  process.env.KIE_API_KEY = "local-fixture";
  expect((await catalog("image")).body.initialModel).toBe(editor);
  expect(newCard("llmImage").modelRef).toBe(editor);
  process.env.MUSE_IMAGE_MODEL = "kie:minimax-h3-image";
  process.env.MUSE_REPLACE_MODEL = "off";
  process.env.MUSE_VIDEO_MODEL = "fal:minimax/h3-max";
  const image = await catalog("image");
  expect(image.body.initialModel).toBe("kie:minimax-h3-image");
  expect(newCard("llmImage").modelRef).toBe("kie:minimax-h3-image");
  expect(newCard("replace").modelRef).toBe("");
  const video = await catalog("video");
  expect(video.body.initialModel).toBe("fal:minimax/h3-max");
  expect(
    video.operation("fal:minimax/h3-max", "video-generation").availability
  ).toMatchObject({ reason: "host-unconfigured" });
  expect(newCard("llmVideo").modelRef).toBe("fal:minimax/h3-max");
  expect(calls).toHaveLength(0);
});

test("the text and chat defaults use reviewed models and preserve an explicit choice", async () => {
  process.env.OPENROUTER_API_KEY = "local-fixture";
  const first = await catalog("text");
  expect(first.body.initialModel).toBe(vision);
  expect(newCard("llmText").modelRef).toBe(vision);
  process.env.MUSE_TEXT_MODEL = text;
  process.env.MUSE_CHAT_MODEL = "vercel:deepseek/deepseek-v4.1-flash";
  const second = await catalog("text");
  expect(second.body.initialModel).toBe(text);
  expect(second.body.initialChatModel).toBe(
    "vercel:deepseek/deepseek-v4.1-flash"
  );
  expect(newCard("chat")).toMatchObject({
    modelRef: "vercel:deepseek/deepseek-v4.1-flash",
    settings: {},
  });
  expect(newCard("llmText").modelRef).toBe(text);
  expect(calls).toHaveLength(0);
});

test("incompatible creation settings cannot silently select a different operation", () => {
  for (const [key, ref] of Object.entries({
    MUSE_TEXT_MODEL: "kie:unreviewed-text",
    MUSE_CHAT_MODEL: vision,
    MUSE_IMAGE_MODEL: "fal:fal-ai/seedvr/upscale/image",
    MUSE_VIDEO_MODEL: "fal:fal-ai/rife/video",
    MUSE_SOUND_MODEL: "kie:ai-music-api/generate",
  })) {
    process.env[key] = ref;
    expect(validateMuseInitialModels).toThrow(key);
    Reflect.deleteProperty(process.env, key);
  }
  for (const ref of [
    "anthropic:claude-haiku-5-5",
    "vercel:openai/gpt-6.2-sol",
  ]) {
    process.env.MUSE_TEXT_MODEL = ref;
    expect(validateMuseInitialModels).toThrow("MUSE_TEXT_MODEL");
  }
  Reflect.deleteProperty(process.env, "MUSE_TEXT_MODEL");
  process.env.MUSE_SOUND_MODEL = "kie:ai-music-api/sounds";
  expect(validateMuseInitialModels).not.toThrow();
  expect(calls).toHaveLength(0);
});

function name(body: Record<string, unknown>, mockOnly = false) {
  const request = new Request("http://localhost/api/llm/name", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "Demo", ...body }),
  });
  setRequestPerson(request, { ...DEV_PERSON, mockOnly });
  return names.handle(request);
}

test("defaults keep host-qualified naming, detection and editing independent", async () => {
  const a = await catalog("text");
  expect(a.response.status).toBe(200);
  expect(a.response.headers.get("cache-control")).toBe("private, no-store");
  expect(a.operation("vercel:openai/gpt-6-luna")).toMatchObject({
    museActions: { nameImage: true, findObjects: true },
    availability: { state: "unavailable", reason: "host-unconfigured" },
  });
  expect(a.operation("vercel:meta/llama-3.1-8b").museActions).toEqual({
    nameText: true,
  });
  expect(a.operation(vision).museActions).toBeUndefined();
  expect(selectAction(registry, "nameText", "openrouter")).toMatchObject({
    operation: { modelRef: text },
  });
  expect(selectAction(registry, "nameImage", "fal").status).toBe("invalid");
  expect(replaceDefault()).toBe("fal:openai/gpt-image-2.6/flare");
  process.env.MUSE_REPLACE_MODEL = editor;
  const b = await catalog("image");
  expect(b.operation(editor, "image-generation").museActions).toBeUndefined();
  expect(b.operation(editor, "image-references")).toMatchObject({
    museActions: { replace: "default" },
    availability: { reason: "host-unconfigured" },
  });
  expect(
    b.operation("fal:meta/muse-image", "image-references").museActions
  ).toEqual({ replace: "eligible" });
  expect(
    b.operation("openrouter:meta/muse-image", "image-references").museActions
  ).toBeUndefined();
  expect(replaceDefault()).toBe(editor);
  expect(await name({ text: "task" })).toHaveProperty("status", 400);
  expect(calls).toHaveLength(0);
});

test("off and invalid stay distinct, never advertise a fallback or echo raw configuration", async () => {
  process.env.MUSE_REPLACE_MODEL = "off";
  process.env.MUSE_NAME_TEXT_MODEL = "vercel:alibaba/qwen3.7-flash";
  process.env.MUSE_NAME_IMAGE_MODEL = "off";
  process.env.MUSE_FIND_OBJECTS_MODEL = "private-malformed-value";
  const a = await catalog("text", false, true);
  expect(a.body.museActionStatus).toEqual({
    nameText: "invalid",
    nameImage: "off",
    replace: "off",
    findObjects: "invalid",
  });
  expect(JSON.stringify(a.body)).not.toContain("private-malformed-value");
  expect(a.operation("vercel:openai/gpt-6-luna").museActions).toBeUndefined();
  expect(replaceDefault()).toBe("");
  expect(
    (await catalog("image", false, true)).operation(editor, "image-references")
      .museActions
  ).toBeUndefined();
  process.env.MUSE_FIND_OBJECTS_MODEL = "vercel:alibaba/qwen3.7-flash";
  process.env.MUSE_REPLACE_MODEL = "openrouter:meta/muse-image";
  process.env.MUSE_NAME_TEXT_MODEL = "";
  expect(museActionCatalog(registry, "vercel").status).toEqual({
    nameText: "invalid",
    nameImage: "off",
    replace: "invalid",
    findObjects: "invalid",
  });
  expect((await name({ text: "task", mock: true })).status).toBe(400);
  expect((await name({ imageDataUrl: "bad", mock: true })).status).toBe(400);
  expect(calls).toHaveLength(0);
  expect(records).toHaveLength(0);
});

test("discovery pins independent naming defaults and rechecks access, contract and budget at the provider boundary", async () => {
  process.env.MUSE_NAME_TEXT_MODEL = text;
  process.env.MUSE_NAME_IMAGE_MODEL = vision;
  process.env.MUSE_FIND_OBJECTS_MODEL = "off";
  process.env.OPENROUTER_API_KEY = "test-key";
  const denied = await catalog("text", true);
  expect(denied.operation(text).availability).toEqual({
    state: "unavailable",
    reason: "person-denied",
  });
  const a = await catalog("text");
  expect(a.operation(text)).toMatchObject({
    availability: { state: "available" },
    museActions: { nameText: true },
  });
  expect(a.operation(vision).museActions).toEqual({ nameImage: true });
  const pin = (id: string) => ({
    modelRef: id,
    operationId: "text-generation",
    contract: a.operation(id).contract,
  });
  const image = {
    ...pin(vision),
    imageDataUrl: `data:image/png;base64,${Buffer.from(tinyPng()).toString("base64")}`,
  };
  const request = { ...pin(text), text: "task" };
  expect((await name(request, true)).status).toBe(403);
  expect((await name({ text: "task" })).status).toBe(409);
  expect((await name({ ...request, operationId: "other" })).status).toBe(409);
  expect((await name({ ...request, contract: undefined })).status).toBe(409);
  expect(calls).toHaveLength(0);
  expect((await name(request)).status).toBe(200);
  process.env.MUSE_NAME_TEXT_MODEL = "off";
  expect((await name(image)).status).toBe(200);
  process.env.MUSE_NAME_IMAGE_MODEL = "vercel:openai/gpt-6-luna";
  expect((await name(image)).status).toBe(409);
  expect((await name(request)).status).toBe(400);
  expect(calls).toMatchObject([
    {
      host: "openrouter",
      input: { model: "meta-llama/llama-3.1-8b-instruct", maxOutputTokens: 24 },
    },
    {
      host: "openrouter",
      input: {
        model: "openai/gpt-6-luna",
        maxOutputTokens: 24,
        contractRoute: { openaiEffort: "none" },
      },
    },
  ]);
  expect(records).toHaveLength(2);
  setActiveProviderId("mock");
  expect(
    (await catalog("text", true)).operation(vision).availability
  ).toMatchObject({ reason: "person-denied" });
  expect(
    (await catalog("text", true, true)).operation(vision).availability
  ).toEqual({ state: "available" });
});
