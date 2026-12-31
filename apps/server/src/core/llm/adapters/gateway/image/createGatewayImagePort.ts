import type { ModelCapabilities } from "@splayflo/models";
import {
  generateImage as aiGenerateImage,
  generateText as aiGenerateText,
  type ImageModel,
  type LanguageModel,
} from "ai";
import { contractTextOptions } from "@/core/llm/adapters/gateway/contractTextOptions";
import { toImageWarnings } from "@/core/llm/adapters/gateway/toImageWarnings";
import type { CapabilitiesLookup } from "@/core/llm/catalog/capabilitiesFor";
import { readGatewayCost } from "@/core/llm/cost/readGatewayCost";
import { sumStepCosts } from "@/core/llm/cost/sumStepCosts";
import { withCost } from "@/core/llm/cost/withCost";
import type {
  ImageProviderInput,
  SynchronousImagePort,
} from "@/core/llm/imageJobs/types";
import type { ImageRequest } from "@/core/llm/types";
import type { ProviderDispatchFailure } from "@/core/llm/video/types";
import { getErrorMessage } from "@/utils/getErrorMessage";
import {
  type ChatImageCallOptions,
  chatImageCallOptions,
} from "./chatImageCallOptions";
import { classifyGatewayImageError } from "./classifyGatewayImageError";
import {
  type ImageModelCallOptions,
  imageModelCallOptions,
} from "./imageModelCallOptions";

export type GatewayImagePortDeps = {
  lookup: (modelId: string) => Promise<CapabilitiesLookup>;
  imageModel: (modelId: string) => ImageModel;
  languageModel: (modelId: string) => LanguageModel;
};

type GenerateResult = Awaited<ReturnType<SynchronousImagePort["generate"]>>;

/**
 * Every call passes `maxRetries: 0`: the SDK default of 2 would turn one
 * dispatch into up to three charges.
 */
const NO_RETRIES = 0;

function toImageRequest(input: ImageProviderInput): ImageRequest {
  const settings = input.settings ?? {};
  return {
    model: input.model,
    prompt: input.prompt,
    images: input.images,
    aspectRatio: settings.aspectRatio,
    imageSize: settings.imageSize,
    quality: settings.quality,
    outputFormat: settings.outputFormat,
    seed: settings.seed,
  };
}

/** Nothing left this process, so nothing was billed. */
function rejectedBeforeCall(cause: unknown): ProviderDispatchFailure {
  return { ok: false, certainty: "rejected", error: getErrorMessage(cause) };
}

async function generateChatImage(
  deps: GatewayImagePortDeps,
  req: ImageRequest,
  capabilities: ModelCapabilities,
  signal: AbortSignal
): Promise<GenerateResult> {
  let model: LanguageModel;
  let options: ChatImageCallOptions;
  try {
    model = deps.languageModel(req.model);
    options = chatImageCallOptions(req, capabilities);
  } catch (cause) {
    return rejectedBeforeCall(cause);
  }
  try {
    const result = await aiGenerateText({
      model,
      ...options,
      maxRetries: NO_RETRIES,
      abortSignal: signal,
    });
    const cost = withCost(
      sumStepCosts(result.steps.map((step) => readGatewayCost(step)))
    );
    const image = result.files.find((file) =>
      file.mediaType.startsWith("image/")
    );
    if (image === undefined) {
      return {
        ok: false,
        certainty: "unknown",
        error: "Gateway multimodal model returned no image",
        ...cost,
      };
    }
    return {
      ok: true,
      bytes: image.uint8Array,
      mediaType: image.mediaType,
      ...cost,
    };
  } catch (cause) {
    return classifyGatewayImageError(cause);
  }
}

async function generateModelImage(
  deps: GatewayImagePortDeps,
  req: ImageRequest,
  capabilities: ModelCapabilities,
  signal: AbortSignal
): Promise<GenerateResult> {
  let model: ImageModel;
  let options: ImageModelCallOptions;
  try {
    model = deps.imageModel(req.model);
    options = imageModelCallOptions(req, capabilities);
  } catch (cause) {
    return rejectedBeforeCall(cause);
  }
  try {
    const result = await aiGenerateImage({
      model,
      ...options,
      maxRetries: NO_RETRIES,
      abortSignal: signal,
    });
    const cost = withCost(
      readGatewayCost({ providerMetadata: result.providerMetadata })
    );
    const image = result.images[0];
    if (image === undefined) {
      return {
        ok: false,
        certainty: "unknown",
        error: "Gateway image model returned no image",
        ...cost,
      };
    }
    const warnings = toImageWarnings(result.warnings);
    return {
      ok: true,
      bytes: image.uint8Array,
      mediaType: image.mediaType,
      ...(warnings.length === 0 ? {} : { warnings: [...warnings] }),
      ...cost,
    };
  } catch (cause) {
    return classifyGatewayImageError(cause);
  }
}

/**
 * The gateway's image hosts answer in one call. A failure keeps its original
 * error until `classifyGatewayImageError` has decided whether a charge may
 * have happened; only then is it flattened to a message.
 */
export function createGatewayImagePort(
  deps: GatewayImagePortDeps
): SynchronousImagePort {
  return {
    kind: "synchronous",

    async generate(input, signal) {
      if (input.kind === "contract") {
        const encoded = input.accepted.encoded;
        if (encoded.kind !== "sdk-image") {
          return {
            ok: false,
            certainty: "rejected",
            error: "Wrong Gateway image contract codec",
          };
        }
        const request = encoded.request;
        try {
          const aspectRatio = request.settings?.aspectRatio;
          const match = aspectRatio?.match(/^(\d+):(\d+)$/);
          const ratio = match
            ? (`${Number(match[1])}:${Number(match[2])}` satisfies `${number}:${number}`)
            : undefined;
          const result = await aiGenerateImage({
            model: deps.imageModel(request.model),
            prompt: request.images?.length
              ? { text: request.prompt, images: [...request.images] }
              : request.prompt,
            n: 1,
            maxRetries: 0,
            abortSignal: signal,
            ...(ratio ? { aspectRatio: ratio } : {}),
            ...(request.settings?.seed === undefined
              ? {}
              : { seed: request.settings.seed }),
            providerOptions: contractTextOptions({
              host: "vercel",
              policy: input.accepted.contract.routePolicy,
              acceptsImages: false,
            }),
          });
          if (result.images.length !== 1 || !result.images[0]) {
            return {
              ok: false,
              certainty: "unknown",
              error: "Gateway contract requires one image output",
            };
          }
          return {
            ok: true,
            bytes: result.images[0].uint8Array,
            mediaType: result.images[0].mediaType,
            ...withCost(
              readGatewayCost({ providerMetadata: result.providerMetadata })
            ),
          };
        } catch (cause) {
          return classifyGatewayImageError(cause);
        }
      }
      const req = toImageRequest(input);
      let resolved: CapabilitiesLookup;
      try {
        resolved = await deps.lookup(req.model);
      } catch (cause) {
        return rejectedBeforeCall(cause);
      }
      if (!resolved.ok) {
        return { ok: false, certainty: "rejected", error: resolved.error };
      }
      return resolved.capabilities.path === "chat"
        ? generateChatImage(deps, req, resolved.capabilities, signal)
        : generateModelImage(deps, req, resolved.capabilities, signal);
    },
  };
}
