import type { RemoteImagePort } from "@/core/llm/imageJobs/types";
import { mockDelayMs } from "./mockDelayMs";
import { parseMockImageJobId } from "./parseMockImageJobId";
import { renderMockDepthImage } from "./renderMockDepthImage";
import { renderMockImage } from "./renderMockImage";
import { renderMockMask } from "./renderMockMask";
import { renderMockScenePlate } from "./renderMockScenePlate";

export type MockImagePortDeps = {
  /** Epoch milliseconds. Injected so tests can move time. */
  now: () => number;
};

const NOT_MINTED = "Not a mock image job";

/**
 * A queued host that keeps nothing in memory: the upstream id carries the
 * time the image is ready and what to render, so a job submitted before a
 * restart still resolves after it. The nonce keeps two runs with the same
 * seed at the same instant apart under the `(provider, upstreamJobId)` index.
 */
export function createMockImagePort(
  deps: MockImagePortDeps = { now: Date.now }
): RemoteImagePort {
  return {
    kind: "remote",

    submit(input) {
      if (input.kind === "contract") {
        const accepted = input.accepted;
        const { manifest } = accepted;
        const replace =
          manifest.action === "replace" ||
          manifest.inputs.some(
            (entry) => entry.kind === "image" && entry.inputKey === "replace:0"
          );
        const format =
          replace &&
          manifest.settings.find((setting) => setting.key === "outputFormat")
            ?.value;
        const marker =
          format === "jpeg" || format === "webp" ? `replace:${format}.` : "";
        if (
          accepted.contract.operationId === "upscale" &&
          accepted.contract.strategy.id === "single-image"
        ) {
          const use = accepted.manifest.inputs.find(
            (entry) => entry.kind === "image" && entry.role === "sourceImage"
          );
          const source =
            use?.kind === "image"
              ? accepted.files.get(use.fileIndex)
              : undefined;
          const factor = accepted.manifest.settings.find(
            (setting) => setting.key === "upscaleFactor"
          )?.value;
          const resolution = accepted.manifest.settings.find(
            (setting) => setting.key === "resolution"
          )?.value;
          const seed = accepted.manifest.settings.find(
            (setting) => setting.key === "seed"
          )?.value;
          if (!source) {
            return Promise.resolve({
              ok: false,
              certainty: "rejected",
              error: "Missing upscale source",
            });
          }
          const longSide = Math.max(source.width, source.height);
          const scale =
            typeof factor === "number"
              ? Math.min(factor, 1024 / longSide)
              : (resolution === "4K" ? 1024 : 512) / longSide;
          const width = Math.max(1, Math.round(source.width * scale));
          const height = Math.max(1, Math.round(source.height * scale));
          return Promise.resolve({
            ok: true,
            upstreamJobId: `${crypto.randomUUID()}.${deps.now() + mockDelayMs()}.${typeof seed === "number" ? seed : 0}.upscale:${width}:${height}`,
          });
        }
        if (
          accepted.contract.modelRef === "fal:openai/gpt-image-2.5/flare" &&
          accepted.contract.operationId === "image-references"
        ) {
          const use = accepted.manifest.inputs.find(
            (entry) => entry.kind === "image"
          );
          const source =
            use?.kind === "image"
              ? accepted.files.get(use.fileIndex)
              : undefined;
          if (!source) {
            return Promise.resolve({
              ok: false,
              certainty: "rejected",
              error: "Missing edit source",
            });
          }
          return Promise.resolve({
            ok: true,
            upstreamJobId: `${crypto.randomUUID()}.${marker}${deps.now() + mockDelayMs()}.0.plate:${source.width}:${source.height}`,
          });
        }

        if (accepted.contract.contractId === "fal:fal-ai/sam-3/image#segment") {
          const use = accepted.manifest.inputs.find(
            (entry) => entry.kind === "image" && entry.role === "sourceImage"
          );
          const source =
            use?.kind === "image"
              ? accepted.files.get(use.fileIndex)
              : undefined;
          if (!source) {
            return Promise.resolve({
              ok: false,
              certainty: "rejected",
              error: "Missing mask source",
            });
          }
          return Promise.resolve({
            ok: true,
            upstreamJobId: `${crypto.randomUUID()}.${deps.now() + mockDelayMs()}.0.mask:${source.width}:${source.height}`,
          });
        }

        if (accepted.contract.output.encoding !== "marigold-spectral") {
          if (
            accepted.contract.output.datatype !== "image" ||
            ![
              "fal-json",
              "kie-image-json",
              "openrouter-image-json",
              "sdk-image",
            ].includes(accepted.encoded.kind)
          ) {
            return Promise.resolve({
              ok: false,
              certainty: "rejected",
              error: "Unsupported mock operation",
            });
          }
          const seed = accepted.manifest.settings.find(
            (setting) => setting.key === "seed"
          )?.value;
          const ratio = accepted.manifest.settings.find(
            (setting) => setting.key === "aspectRatio"
          )?.value;
          return Promise.resolve({
            ok: true,
            upstreamJobId: `${crypto.randomUUID()}.${marker}${deps.now() + mockDelayMs()}.${typeof seed === "number" ? seed : ""}.${typeof ratio === "string" ? ratio : ""}`,
          });
        }
        const sourceUse = accepted.manifest.inputs.find(
          (use) => use.kind === "image" && use.role === "sourceImage"
        );
        const source =
          sourceUse?.kind === "image"
            ? accepted.files.get(sourceUse.fileIndex)
            : undefined;
        if (
          accepted.encoded.kind !== "fal-json" ||
          accepted.contract.output.encoding !== "marigold-spectral" ||
          !source
        ) {
          return Promise.resolve({
            ok: false,
            certainty: "rejected",
            error: "Unsupported mock operation",
          });
        }
        const seed = accepted.manifest.settings.find(
          (setting) => setting.key === "seed"
        )?.value;
        const scale = Math.min(1, 1024 / Math.max(source.width, source.height));
        return Promise.resolve({
          ok: true,
          upstreamJobId: `${crypto.randomUUID()}.${deps.now() + mockDelayMs()}.${typeof seed === "number" ? seed : 0}.depth:${Math.max(1, Math.round(source.width * scale))}:${Math.max(1, Math.round(source.height * scale))}`,
        });
      }
      const readyAt = deps.now() + mockDelayMs();
      const seed = input.settings?.seed ?? "";
      const aspectRatio = input.settings?.aspectRatio ?? "";
      return Promise.resolve({
        ok: true,
        upstreamJobId: `${crypto.randomUUID()}.${readyAt}.${seed}.${aspectRatio}`,
      });
    },

    status(upstreamJobId) {
      const job = parseMockImageJobId(upstreamJobId);
      if (job === undefined) {
        return Promise.resolve({
          ok: false,
          code: "missing",
          error: NOT_MINTED,
        });
      }
      return Promise.resolve({
        ok: true,
        status: deps.now() >= job.readyAt ? "ready" : "pending",
      });
    },

    async result(upstreamJobId) {
      const job = parseMockImageJobId(upstreamJobId);
      if (job === undefined) {
        return Promise.resolve({
          ok: false,
          code: "missing",
          error: NOT_MINTED,
        });
      }
      const waitMs = job.readyAt - deps.now();
      if (waitMs > 0) {
        return Promise.resolve({
          ok: false,
          code: "retryable",
          error: "The mock image is not ready yet",
          retryAfterMs: waitMs,
        });
      }
      const depth = /^depth:(\d+):(\d+)$/.exec(job.aspectRatio ?? "");
      const mask = /^mask:(\d+):(\d+)$/.exec(job.aspectRatio ?? "");
      const plate = /^plate:(\d+):(\d+)$/.exec(job.aspectRatio ?? "");
      const upscale = /^upscale:(\d+):(\d+)$/.exec(job.aspectRatio ?? "");
      const png = plate
        ? renderMockScenePlate(Number(plate[1]), Number(plate[2]))
        : mask
          ? renderMockMask(Number(mask[1]), Number(mask[2]))
          : depth
            ? renderMockDepthImage(Number(depth[1]), Number(depth[2]), job.seed)
            : upscale
              ? renderMockImage(undefined, job.seed, {
                  width: Number(upscale[1]),
                  height: Number(upscale[2]),
                })
              : renderMockImage(job.aspectRatio, job.seed);
      const bytes =
        job.format === "jpeg"
          ? await new Bun.Image(png).jpeg().bytes()
          : job.format === "webp"
            ? await new Bun.Image(png).webp().bytes()
            : png;
      return {
        ok: true,
        stream: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        mediaType: `image/${job.format ?? "png"}`,
        contentLength: bytes.byteLength,
      };
    },

    candidates(upstreamJobId, _signal, output, guidance) {
      const job = parseMockImageJobId(upstreamJobId);
      const mask = /^mask:(\d+):(\d+)$/.exec(job?.aspectRatio ?? "");
      if (!(job && mask) || output.decoder.id !== "mask-candidates") {
        return Promise.resolve({
          ok: false,
          code: "missing",
          error: NOT_MINTED,
        });
      }
      const ids = new Set(
        [...(guidance?.points ?? []), ...(guidance?.boxes ?? [])].map(
          (p) => p.objectId
        )
      );
      const bytes = renderMockMask(Number(mask[1]), Number(mask[2]));
      return Promise.resolve({
        ok: true,
        items: Array.from({ length: Math.max(1, ids.size) }, (_, index) => ({
          index,
          bytes,
          mediaType: "image/png",
        })),
      });
    },

    cancel() {
      return Promise.resolve({ accepted: true });
    },
  };
}
