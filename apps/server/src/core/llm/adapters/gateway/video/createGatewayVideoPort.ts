import { createDownload } from "ai";
import { contractTextOptions } from "@/core/llm/adapters/gateway/contractTextOptions";
import { readGatewayCost } from "@/core/llm/cost/readGatewayCost";
import { withCost } from "@/core/llm/cost/withCost";
import type {
  GatewayVideoPort,
  VideoProviderInput,
} from "@/core/llm/video/types";
import { classifyGatewayVideoError } from "./classifyGatewayVideoError";
import { GatewayVideoDownloadError } from "./GatewayVideoDownloadError";

type GenerateVideoArgs = {
  model: unknown;
  prompt: string | { image: string; text?: string };
  n: number;
  maxRetries: number;
  abortSignal: AbortSignal;
  download: (options: { url: URL; abortSignal?: AbortSignal }) => Promise<{
    data: Uint8Array;
    mediaType: string | undefined;
  }>;
  providerOptions?: ReturnType<typeof contractTextOptions>;
  aspectRatio?: `${number}:${number}`;
  duration?: number;
  seed?: number;
};

type GenerateVideoFn = (args: GenerateVideoArgs) => Promise<{
  video: { uint8Array: Uint8Array; mediaType: string | undefined };
  /** The host's metadata; the gateway may report its bill here (`gateway.cost`). */
  providerMetadata?: unknown;
}>;

export type GatewayVideoPortDeps = {
  generateVideo: GenerateVideoFn;
  videoModel: (modelId: string) => unknown;
  maxBytes: number;
};

const ASPECT_RATIO = /^\d+:\d+$/;

function aspectRatioOf(
  input: VideoProviderInput
): `${number}:${number}` | undefined {
  const raw = input.settings?.aspectRatio;
  if (raw === undefined || !ASPECT_RATIO.test(raw)) {
    return undefined;
  }
  const [width, height] = raw.split(":");
  return `${Number(width)}:${Number(height)}`;
}

export function createGatewayVideoPort(
  deps: GatewayVideoPortDeps
): GatewayVideoPort {
  // The SDK default cap is 2 GiB. Every fetch/size failure inside is tagged so
  // the classifier can tell "download failed" (unknown) from "call refused".
  const download = createDownload({ maxBytes: deps.maxBytes });
  const taggedDownload: GenerateVideoArgs["download"] = async (options) => {
    try {
      return await download(options);
    } catch (cause) {
      throw new GatewayVideoDownloadError(
        cause instanceof Error
          ? cause.message
          : "The generated video could not be downloaded"
      );
    }
  };

  return {
    kind: "synchronous",

    async generate(submitted, signal) {
      let input = submitted;
      const contractRoute =
        input.kind === "contract"
          ? input.accepted.contract.routePolicy
          : undefined;
      if (input.kind === "contract") {
        if (input.accepted.encoded.kind !== "sdk-video") {
          return {
            ok: false,
            certainty: "rejected",
            error: "Wrong Gateway video contract codec",
          };
        }
        input = input.accepted.encoded.request;
      }
      const aspectRatio = aspectRatioOf(input);
      try {
        const result = await deps.generateVideo({
          model: deps.videoModel(input.model),
          prompt:
            input.image === undefined
              ? input.prompt
              : { image: input.image, text: input.prompt },
          // Batching belongs to Flow's separately identified targets, never
          // hidden inside one SDK call.
          n: 1,
          // The SDK default is 2; one durable dispatch would become 3 charges.
          maxRetries: 0,
          abortSignal: signal,
          download: taggedDownload,
          ...(contractRoute
            ? {
                providerOptions: contractTextOptions({
                  host: "vercel",
                  policy: contractRoute,
                  acceptsImages: false,
                }),
              }
            : {}),
          ...(aspectRatio === undefined ? {} : { aspectRatio }),
          ...(input.settings?.duration === undefined
            ? {}
            : { duration: input.settings.duration }),
          ...(input.settings?.seed === undefined
            ? {}
            : { seed: input.settings.seed }),
        });
        return {
          ok: true,
          bytes: result.video.uint8Array,
          // Guessing MP4 would make Flow's decoder the one that discovers the lie.
          mediaType: result.video.mediaType ?? "application/octet-stream",
          ...withCost(
            readGatewayCost({ providerMetadata: result.providerMetadata })
          ),
        };
      } catch (cause) {
        return classifyGatewayVideoError(cause);
      }
    },
  };
}
