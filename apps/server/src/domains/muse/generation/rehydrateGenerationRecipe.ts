import { parseModelRef } from "@splayflo/models";
import { isAcceptedProvenance } from "@splayflo/wire";
import { webpDataUrlToPng } from "@/core/llm/adapters/openrouter/media/webpDataUrlToPng";
import { decodeSubmissionManifest } from "@/core/llm/contracts/decodeSubmissionManifest";
import type {
  CheckedImage,
  CheckedVideo,
  ContractProviderInput,
  EncodedOperation,
  FalUpload,
} from "@/core/llm/contracts/types";
import type { ProviderId } from "@/core/llm/provider";
import { providerIdForHost } from "@/core/llm/providerIdForHost";
import type { MediaStore } from "@/domains/muse/media/types";
import { isRecord } from "@/types/typeguards/isRecord";
import {
  GENERATION_IMAGE_SLOT,
  GENERATION_RECIPE_VERSION,
} from "./generationRecipeFormat";
import { readFrozenKieImageCall } from "./readFrozenKieImageCall";
import { readFrozenKieSunoAudioCall } from "./readFrozenKieSunoAudioCall";
import { readFrozenKieVideoCall } from "./readFrozenKieVideoCall";
import { readFrozenTextCall } from "./readFrozenTextCall";
import { readGenerationInputs } from "./readGenerationInputs";

const ENCODED_KIND = {
  "ai-sdk-messages": "sdk-text",
  "ai-sdk-image": "sdk-image",
  "ai-sdk-video": "sdk-video",
  "openrouter-image-json": "openrouter-image-json",
  "fal-json": "fal-json",
  "kie-image-json": "kie-image-json",
  "kie-video-json": "kie-video-json",
  "kie-suno-audio-json": "kie-suno-audio-json",
} satisfies Record<string, EncodedOperation["kind"]>;

type RestoredCall = {
  provider: ProviderId;
  model: string;
  accepted: ContractProviderInput["accepted"];
};

function fillImageSlots(
  value: unknown,
  files: ReadonlyMap<number, CheckedImage>
): unknown {
  if (Array.isArray(value)) {
    return value.map((entry: unknown) => fillImageSlots(entry, files));
  }
  if (!isRecord(value)) {
    return value;
  }
  if (Object.hasOwn(value, GENERATION_IMAGE_SLOT)) {
    const index = value[GENERATION_IMAGE_SLOT];
    const file = typeof index === "number" ? files.get(index) : undefined;
    if (!file || Object.keys(value).length !== 1) {
      throw new Error("Invalid generation image slot");
    }
    return file.dataUrl;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      fillImageSlots(entry, files),
    ])
  );
}

function readAssetHashes(value: unknown): Record<string, string> | null {
  if (!isRecord(value)) {
    return null;
  }
  const hashes: Record<string, string> = {};
  for (const [index, hash] of Object.entries(value)) {
    if (!/^(0|[1-9][0-9]*)$/.test(index) || typeof hash !== "string") {
      return null;
    }
    hashes[index] = hash;
  }
  return hashes;
}

function readStrategy(
  value: unknown
): RestoredCall["accepted"]["contract"]["strategy"] | null {
  if (!isRecord(value) || value.version !== 1) {
    return null;
  }
  const { id } = value;
  switch (id) {
    case "message-content":
    case "text-prompt":
    case "reference-images":
    case "reference-video":
    case "boundary-frames":
    case "camera-motion":
    case "keyframes":
    case "single-image":
    case "single-video":
      return { id, version: value.version };
    default:
      return null;
  }
}

function readFrozenMediaCall(
  value: unknown,
  videos: ReadonlyMap<number, CheckedVideo>
): Exclude<EncodedOperation, { kind: "sdk-text" }> | null {
  if (!isRecord(value)) {
    return null;
  }
  if (value.kind === "fal-json") {
    if (
      typeof value.endpointId !== "string" ||
      !isRecord(value.body) ||
      !Array.isArray(value.uploads)
    ) {
      return null;
    }
    const uploads: FalUpload[] = [];
    for (const slot of value.uploads) {
      if (
        !isRecord(slot) ||
        typeof slot.field !== "string" ||
        typeof slot.index !== "number" ||
        (slot.append !== undefined && slot.append !== true)
      ) {
        return null;
      }
      const video = videos.get(slot.index);
      if (!video) {
        return null;
      }
      uploads.push({
        field: slot.field,
        video,
        ...(slot.append ? { append: true } : {}),
      });
    }
    return {
      kind: "fal-json",
      endpointId: value.endpointId,
      body: value.body,
      ...(uploads.length ? { uploads } : {}),
    };
  }
  if (value.kind === "openrouter-image-json") {
    return isRecord(value.body) ? { kind: value.kind, body: value.body } : null;
  }
  if (value.kind !== "sdk-image" && value.kind !== "sdk-video") {
    return null;
  }
  const request = value.request;
  if (
    !isRecord(request) ||
    typeof request.model !== "string" ||
    typeof request.prompt !== "string" ||
    !isRecord(request.settings)
  ) {
    return null;
  }
  const { seed, aspectRatio, duration } = request.settings;
  if (
    Object.keys(request).some(
      (key) =>
        ![
          "model",
          "prompt",
          "settings",
          value.kind === "sdk-image" ? "images" : "image",
        ].includes(key)
    ) ||
    Object.keys(request.settings).some(
      (key) => !["seed", "aspectRatio", "duration"].includes(key)
    ) ||
    (seed !== undefined &&
      (typeof seed !== "number" || !Number.isFinite(seed))) ||
    (aspectRatio !== undefined &&
      (typeof aspectRatio !== "string" || !/^\d+:\d+$/.test(aspectRatio))) ||
    (duration !== undefined &&
      (value.kind !== "sdk-video" ||
        typeof duration !== "number" ||
        !Number.isFinite(duration)))
  ) {
    return null;
  }
  const base = { model: request.model, prompt: request.prompt };
  const settings = {
    ...(seed === undefined ? {} : { seed }),
    ...(aspectRatio === undefined ? {} : { aspectRatio }),
  };
  if (value.kind === "sdk-image") {
    const images = request.images;
    return images === undefined ||
      (Array.isArray(images) &&
        images.every((image): image is string => typeof image === "string"))
      ? {
          kind: value.kind,
          request: {
            ...base,
            settings,
            ...(images === undefined ? {} : { images }),
          },
        }
      : null;
  }
  const image = request.image;
  return image === undefined || typeof image === "string"
    ? {
        kind: value.kind,
        request: {
          ...base,
          settings: {
            ...settings,
            ...(duration === undefined ? {} : { duration }),
          },
          ...(image === undefined ? {} : { image }),
        },
      }
    : null;
}

/** Rehydrate only the persisted recipe version. This never resolves a
 * contract, consults a live canvas or composes a provider request again. */
export async function rehydrateGenerationRecipe(args: {
  version: number | null;
  recipe: unknown;
  provenance: unknown;
  mock: boolean | null;
  media: MediaStore;
  personId: string;
}): Promise<RestoredCall | null> {
  const { recipe, provenance } = args;
  if (
    args.version !== GENERATION_RECIPE_VERSION ||
    !isRecord(recipe) ||
    typeof args.mock !== "boolean" ||
    recipe.mock !== args.mock ||
    (recipe.provider === "mock") !== args.mock ||
    typeof recipe.requestedMock !== "boolean" ||
    (recipe.requestedMock && !args.mock) ||
    recipe.codecVersion !== 1 ||
    !isAcceptedProvenance(provenance) ||
    !Array.isArray(recipe.originals) ||
    !recipe.originals.every(
      (hash): hash is string => typeof hash === "string"
    ) ||
    !isRecord(recipe.requirements) ||
    !Array.isArray(recipe.conversions)
  ) {
    return null;
  }
  const decoded = decodeSubmissionManifest(recipe.manifest);
  const host = parseModelRef(provenance.modelRef);
  const strategy = readStrategy(recipe.strategy);
  const assets = readAssetHashes(recipe.assets);
  const outputMime = recipe.requirements.outputMime;
  if (
    !(decoded.ok && host && strategy && assets) ||
    recipe.model !== host.modelId ||
    decoded.manifest.modelRef !== provenance.modelRef ||
    decoded.manifest.operationId !== provenance.operationId ||
    decoded.manifest.mock !== args.mock ||
    decoded.manifest.contract.contractId !== provenance.contract.contractId ||
    decoded.manifest.contract.revision !== provenance.contract.revision ||
    decoded.manifest.contract.fingerprint !== provenance.contract.fingerprint ||
    decoded.manifest.outputModality !== provenance.output.datatype ||
    provenance.output.decoder.version !== 1 ||
    (outputMime !== undefined && typeof outputMime !== "string")
  ) {
    return null;
  }
  const provider = args.mock ? "mock" : providerIdForHost(host.host);
  if (recipe.provider !== provider) {
    return null;
  }
  const codec = recipe.codec;
  const output = provenance.output.datatype;
  if (
    !(
      codec === "ai-sdk-messages" ||
      codec === "ai-sdk-image" ||
      codec === "ai-sdk-video" ||
      codec === "openrouter-image-json" ||
      codec === "fal-json" ||
      codec === "kie-image-json" ||
      codec === "kie-video-json" ||
      codec === "kie-suno-audio-json"
    ) ||
    (host.host === "fal" && (codec !== "fal-json" || output === "text")) ||
    (host.host === "kie") !==
      (codec === "kie-image-json" ||
        codec === "kie-video-json" ||
        codec === "kie-suno-audio-json") ||
    (codec === "kie-suno-audio-json" &&
      (output !== "audio" ||
        provenance.output.decoder.id !== "kie-suno-tracks" ||
        strategy.id !== "text-prompt" ||
        recipe.conversions.length > 0)) ||
    (codec === "kie-image-json" &&
      (provenance.output.decoder.id !== "kie-image-url" ||
        recipe.conversions.length > 0)) ||
    (codec === "kie-video-json" &&
      (output !== "video" ||
        provenance.output.decoder.id !== "video-url" ||
        recipe.conversions.length > 0)) ||
    (output === "text"
      ? codec !== "ai-sdk-messages" ||
        provenance.output.decoder.id !== "sdk-text" ||
        recipe.conversions.length > 0
      : (host.host === "openrouter" &&
          (codec !== "openrouter-image-json" || output !== "image")) ||
        (host.host === "vercel" &&
          !(
            (codec === "ai-sdk-image" && output === "image") ||
            (codec === "ai-sdk-video" && output === "video")
          )) ||
        host.host === "anthropic")
  ) {
    return null;
  }
  const manifest = decoded.manifest;
  const inputs = await readGenerationInputs(
    args.media,
    args.personId,
    {
      submission: manifest,
      assets,
      originals: recipe.originals,
      requirements: outputMime === undefined ? {} : { outputMime },
    },
    recipe.segmentImage === true
  );
  if (!inputs.ok) {
    return null;
  }
  const files = new Map(inputs.files);
  try {
    for (const conversion of recipe.conversions) {
      if (!isRecord(conversion) || typeof conversion.index !== "number") {
        return null;
      }
      const original = files.get(conversion.index);
      const converted = provenance.media.find(
        ({ sha256 }) => sha256 === conversion.sha256
      );
      if (
        original?.mime !== "image/webp" ||
        converted?.mime !== "image/png" ||
        !converted.conversions.some(
          ({ id, version }) => id === "webp-to-png" && version === 1
        )
      ) {
        return null;
      }
      const dataUrl = await webpDataUrlToPng(original.dataUrl);
      const bytes = Buffer.from(
        dataUrl.slice("data:image/png;base64,".length),
        "base64"
      );
      const hash = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
      if (`sha256:${hash}` !== converted.sha256) {
        return null;
      }
      const { conversions: _, ...facts } = converted;
      files.set(conversion.index, {
        ...facts,
        dataUrl,
        convertedFrom: original,
      });
    }
    const frozen = fillImageSlots(recipe.encoded, files);
    const encoded =
      codec === "ai-sdk-messages"
        ? readFrozenTextCall(
            frozen,
            host.modelId,
            host.host,
            provenance.routePolicy,
            manifest
          )
        : codec === "kie-image-json"
          ? readFrozenKieImageCall(frozen, manifest, files)
          : codec === "kie-video-json"
            ? readFrozenKieVideoCall(frozen, manifest, files)
            : codec === "kie-suno-audio-json"
              ? readFrozenKieSunoAudioCall(frozen, manifest, provenance)
              : readFrozenMediaCall(frozen, inputs.videos);
    if (
      !encoded ||
      encoded.kind !== ENCODED_KIND[codec] ||
      (encoded.kind === "sdk-text" && output !== "text") ||
      ((encoded.kind === "fal-json" ||
        encoded.kind === "kie-image-json" ||
        encoded.kind === "kie-video-json" ||
        encoded.kind === "kie-suno-audio-json") &&
        (provenance.routePolicy.kind !== "exact-endpoint" ||
          provenance.routePolicy.endpointId !== encoded.endpointId))
    ) {
      return null;
    }
    return {
      provider,
      model: recipe.model,
      accepted: {
        contract: {
          contractId: provenance.contract.contractId,
          modelRef: provenance.modelRef,
          operationId: provenance.operationId,
          routePolicy: provenance.routePolicy,
          output: provenance.output,
          strategy,
        },
        manifest,
        files,
        videos: inputs.videos,
        encoded,
        provenance,
      },
    };
  } catch {
    return null;
  }
}
