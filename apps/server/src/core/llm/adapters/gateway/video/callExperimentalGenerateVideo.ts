import { experimental_generateVideo } from "ai";
import { isRecord, isString } from "@/types/typeguards";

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
  aspectRatio?: `${number}:${number}`;
  duration?: number;
  seed?: number;
};

function isVideoModel(
  value: unknown
): value is Parameters<typeof experimental_generateVideo>[0]["model"] {
  if (isString(value)) {
    return true;
  }
  return isRecord(value) && "modelId" in value;
}

/** Bridges the port's `unknown` model slot to the SDK without type assertions. */
export async function callExperimentalGenerateVideo(args: GenerateVideoArgs) {
  if (!isVideoModel(args.model)) {
    throw new Error("The configured video model is not usable");
  }
  const result = await experimental_generateVideo({
    model: args.model,
    prompt: args.prompt,
    n: args.n,
    maxRetries: args.maxRetries,
    abortSignal: args.abortSignal,
    download: args.download,
    ...(args.aspectRatio === undefined
      ? {}
      : { aspectRatio: args.aspectRatio }),
    ...(args.duration === undefined ? {} : { duration: args.duration }),
    ...(args.seed === undefined ? {} : { seed: args.seed }),
  });
  return {
    video: {
      uint8Array: result.video.uint8Array,
      mediaType: result.video.mediaType,
    },
    providerMetadata: result.providerMetadata,
  };
}
