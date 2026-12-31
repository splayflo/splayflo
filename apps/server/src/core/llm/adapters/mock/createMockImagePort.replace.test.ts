import { afterEach, expect, test } from "bun:test";
import { supportsMuseAction } from "@splayflo/models/contracts/routing/supportsMuseAction";
import type { RoutingOperation } from "@splayflo/models/contracts/types";
import type { SubmissionManifest } from "@splayflo/wire";
import { DEV_PERSON } from "@/core/auth/constants";
import { admitOperation } from "@/core/llm/contracts/admitOperation";
import { catalogGrant } from "@/core/llm/contracts/catalogGrant";
import { inspectSubmissionFiles } from "@/core/llm/contracts/inspectSubmissionFiles";
import { createMockImagePort } from "./createMockImagePort";
import { renderMockImage } from "./renderMockImage";

const previous = process.env.LLM_MOCK_DELAY_MS;
const { records, registry } = await catalogGrant();
const plate = "fal:openai/gpt-image-2.5/flare";
const editors = records.flatMap(
  ({ modelRef }) =>
    registry
      .lookupApprovedModel(modelRef)
      ?.operations.filter((operation) =>
        supportsMuseAction(operation, "replace")
      ) ?? []
);

afterEach(() => {
  if (previous === undefined) {
    Reflect.deleteProperty(process.env, "LLM_MOCK_DELAY_MS");
  } else {
    process.env.LLM_MOCK_DELAY_MS = previous;
  }
});

test("all advertised Replace editors deliver source-matching bytes through a restarted mock host", async () => {
  process.env.LLM_MOCK_DELAY_MS = "0";
  async function submit(
    operation: RoutingOperation,
    format: string,
    source: Blob,
    kind: "replace" | "legacy" | "ordinary"
  ) {
    const { modelRef, operationId, contract } = operation;
    const manifest: SubmissionManifest = {
      version: 2,
      modelRef,
      operationId,
      contract,
      mock: true,
      ...(kind === "replace" ? { action: "replace" } : {}),
      outputModality: "image",
      settings: [{ key: "outputFormat", value: format, origin: "explicit" }],
      inputs: [
        {
          kind: "text",
          inputKey: "authored:user",
          origin: "user",
          role: "prompt",
          text: "Change the marked area.",
        },
        {
          kind: "image",
          inputKey: kind === "ordinary" ? "reference" : "replace:0",
          role: "references",
          fileIndex: 0,
        },
      ],
    };
    const inspected = await inspectSubmissionFiles(manifest, [source]);
    if (!inspected.ok) {
      throw new Error(inspected.error);
    }
    expect(inspected.files.get(0)?.mime).toBe(source.type);
    const admitted = await admitOperation({
      registry,
      manifest,
      files: inspected.files,
      person: DEV_PERSON,
      hostAvailable: false,
    });
    if (!admitted.ok) {
      throw new Error(`${modelRef} ${format}: ${admitted.error}`);
    }
    const signal = new AbortController().signal;
    const job = await createMockImagePort({ now: () => 1000 }).submit(
      { kind: "contract", accepted: admitted.accepted },
      signal
    );
    if (!job.ok) {
      throw new Error(job.error);
    }
    const after = createMockImagePort({ now: () => 2000 });
    expect(await after.status(job.upstreamJobId, signal)).toEqual({
      ok: true,
      status: "ready",
    });
    const result = await after.result(job.upstreamJobId, signal);
    if (!result.ok) {
      throw new Error(result.error);
    }
    const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
    const expected = kind === "ordinary" ? "png" : format;
    expect(result.mediaType).toBe(`image/${expected}`);
    expect(result.contentLength).toBe(bytes.length);
    if (expected === "jpeg") {
      expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff");
      expect(bytes.subarray(-2).toString("hex")).toBe("ffd9");
    } else if (expected === "webp") {
      expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
    } else {
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    }
    expect(await new Bun.Image(bytes).metadata()).toMatchObject({
      format: expected,
      width: 512,
      height: modelRef === plate ? 384 : 512,
    });
  }

  const png = renderMockImage("4:3", 3);
  const sources = {
    png,
    jpeg: await new Bun.Image(png).jpeg().bytes(),
    webp: await new Bun.Image(png).webp().bytes(),
  };
  expect(editors.map(({ modelRef }) => modelRef)).toEqual(
    expect.arrayContaining([
      plate,
      "fal:openai/gpt-image-2.6/flare",
      "kie:nano-banana-2-1",
      "kie:minimax-h3-image",
    ])
  );
  for (const editor of editors) {
    for (const [format, bytes] of Object.entries(sources)) {
      if (!editor.settings.outputFormat?.values?.includes(format)) {
        continue;
      }
      const source = new Blob([bytes], { type: `image/${format}` });
      await submit(editor, format, source, "replace");
      if (
        editor.modelRef === plate ||
        editor.modelRef === "fal:openai/gpt-image-2.6/flare"
      ) {
        await submit(editor, format, source, "legacy");
        await submit(editor, format, source, "ordinary");
      }
    }
  }
});
