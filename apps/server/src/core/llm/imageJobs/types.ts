import type { ContractProviderInput } from "@/core/llm/contracts/types";
import type { HostCost, ImageWarning } from "@/core/llm/types";
import type {
  ProviderDispatchFailure,
  RemoteVideoPort,
} from "@/core/llm/video/types";

export type ImageJobSettings = {
  aspectRatio?: string;
  imageSize?: string;
  quality?: string;
  outputFormat?: string;
  seed?: number;
};

export type ImageProviderInput = {
  kind?: "legacy";
  model: string;
  prompt: string;
  /** Data URLs, typed by their bytes (`sniffImageMime`). */
  images?: string[];
  settings?: ImageJobSettings;
};

/** Bytes in one call. There is no id to poll and nothing to cancel remotely. */
export type SynchronousImagePort = {
  kind: "synchronous";
  generate(
    input: ImageProviderInput | ContractProviderInput,
    signal: AbortSignal
  ): Promise<
    | {
        ok: true;
        bytes: Uint8Array;
        mediaType: string;
        warnings?: ImageWarning[];
        /** What the host reported about this call's bill. */
        cost?: HostCost;
      }
    | ProviderDispatchFailure
  >;
};

export type RemoteImageSubmitResult = Awaited<
  ReturnType<RemoteVideoPort["submit"]>
>;

export type PrepareRemoteImageSubmit = NonNullable<
  RemoteVideoPort["prepareSubmit"]
>;

/** A queued image host keeps the remote video port's observation contract. */
export type RemoteImagePort = Omit<RemoteVideoPort, "submit"> & {
  submit(
    input: ImageProviderInput | ContractProviderInput,
    signal: AbortSignal
  ): Promise<RemoteImageSubmitResult>;
};

export type LlmImageJobProvider = SynchronousImagePort | RemoteImagePort;
