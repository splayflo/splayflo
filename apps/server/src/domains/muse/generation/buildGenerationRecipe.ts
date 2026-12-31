import { type ContractRegistry, parseModelRef } from "@splayflo/models";
import type { GenerationChild } from "@splayflo/wire";
import type { Person } from "@/core/auth/types";
import { admitOperation } from "@/core/llm/contracts/admitOperation";
import { encodeOperation } from "@/core/llm/contracts/encodeOperation";
import type {
  AcceptedSubmission,
  CheckedImage,
} from "@/core/llm/contracts/types";
import type { ProviderId } from "@/core/llm/provider";
import { providerIdForHost } from "@/core/llm/providerIdForHost";
import { isRecord } from "@/types/typeguards/isRecord";
import {
  GENERATION_IMAGE_SLOT,
  GENERATION_RECIPE_VERSION,
} from "./generationRecipeFormat";
import type { CheckedGenerationInputs } from "./readGenerationInputs";
import type { GenerationAcceptance } from "./types";

/** Compare to the reviewed codec output with substituted binary inputs. A
 * coincidental marker in the user's prompt or another scalar stays literal. */
function imageTemplate(
  value: unknown,
  marked: unknown,
  slots: ReadonlyMap<string, { index: number; dataUrl: string }>
): unknown {
  if (typeof marked === "string") {
    const slot = slots.get(marked);
    return slot && slot.dataUrl === value
      ? { [GENERATION_IMAGE_SLOT]: slot.index }
      : value;
  }
  if (Array.isArray(value) && Array.isArray(marked)) {
    return value.map((entry: unknown, index) =>
      imageTemplate(entry, marked[index], slots)
    );
  }
  if (isRecord(value) && isRecord(marked)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        imageTemplate(entry, marked[key], slots),
      ])
    );
  }
  return value;
}

function freezeEncoded(accepted: AcceptedSubmission): Record<string, unknown> {
  const slots = new Map<string, { index: number; dataUrl: string }>();
  const markedFiles = new Map<number, CheckedImage>();
  for (const [index, file] of accepted.files) {
    const marker = `generation-image:${index}`;
    slots.set(marker, { index, dataUrl: file.dataUrl });
    markedFiles.set(index, { ...file, dataUrl: marker });
  }
  const call = accepted.encoded;
  const marked =
    slots.size === 0
      ? call
      : encodeOperation(
          accepted.contract,
          accepted.manifest,
          markedFiles,
          accepted.videos
        );
  if (call.kind === "fal-json" && marked.kind === "fal-json") {
    const videoIndexes = new Map(
      [...accepted.videos].map(([index, video]) => [video, index])
    );
    return {
      kind: call.kind,
      endpointId: call.endpointId,
      body: imageTemplate(call.body, marked.body, slots),
      uploads: (call.uploads ?? []).map(({ field, video, append }) => {
        const index = videoIndexes.get(video);
        if (index === undefined) {
          throw new Error("Unbound generation video upload");
        }
        return { field, index, ...(append ? { append } : {}) };
      }),
    };
  }
  const frozen = imageTemplate(call, marked, slots);
  if (!isRecord(frozen)) {
    throw new Error("Unreadable generation codec");
  }
  return frozen;
}

/** Freeze a reviewed call, including the exact request and binary sources. */
export async function buildGenerationRecipe(args: {
  registry: ContractRegistry;
  person: Person;
  child: GenerationChild;
  inputs: CheckedGenerationInputs;
  provider: ProviderId;
  model: string;
  hostAvailable: boolean;
}) {
  const { child, inputs, provider, model } = args;
  const host = parseModelRef(child.submission.modelRef);
  const mock = provider === "mock";
  if (
    !host ||
    host.modelId !== model ||
    (!mock &&
      (child.submission.mock || provider !== providerIdForHost(host.host)))
  ) {
    return { ok: false, reason: "invalid_request" } satisfies {
      ok: false;
      reason: "invalid_request";
    };
  }
  const admitted = await admitOperation({
    registry: args.registry,
    person: args.person,
    hostAvailable: args.hostAvailable,
    manifest: child.submission,
    files: inputs.files,
    videos: inputs.videos,
  });
  if (!admitted.ok) {
    return admitted;
  }
  const { accepted } = admitted;
  const manifest = { ...accepted.manifest, mock };
  const { assets, originals, requirements } = child;
  return {
    ok: true,
    run: {
      runId: child.runId,
      launchIndex: child.launchIndex,
      submission: {
        ...structuredClone(child),
        submission: manifest,
        gen: {
          ...structuredClone(child.gen),
          mock,
          accepted: accepted.provenance,
        },
      },
      recipeVersion: GENERATION_RECIPE_VERSION,
      recipe: {
        provider,
        model,
        mock,
        requestedMock: child.submission.mock,
        codec: accepted.contract.binding.codec,
        codecVersion: accepted.contract.binding.version,
        strategy: { ...accepted.contract.strategy },
        manifest,
        assets: { ...assets },
        originals: [...originals],
        requirements: { ...requirements },
        encoded: freezeEncoded(accepted),
        conversions: [...accepted.files].flatMap(([index, file]) =>
          file.convertedFrom ? [{ index, sha256: file.sha256 }] : []
        ),
      },
      acceptedProvenance: accepted.provenance,
      outputDecoder: accepted.contract.output,
      mock,
    },
  } satisfies { ok: true; run: GenerationAcceptance["runs"][number] };
}
