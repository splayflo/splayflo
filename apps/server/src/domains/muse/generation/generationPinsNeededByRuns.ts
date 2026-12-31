import { isSegmentCutoutMedia } from "@splayflo/sync";
import { isMediaHash } from "@/domains/muse/media/isMediaHash";
import { maskCandidatesValidator } from "@/domains/muse/service/maskCandidatesSchema";
import { isRecord } from "@/types/typeguards/isRecord";
import type {
  GenerationAssetPin,
  GenerationAssetRole,
  GenerationRecord,
  GenerationResult,
  SunoRunAudio,
} from "./types";

type RetainedRun = {
  recipe: GenerationRecord | null;
  submission: GenerationRecord | null;
  outputDecoder: GenerationRecord | null;
  result: GenerationResult | null;
  sunoAudio?: SunoRunAudio | null;
};

/** Reconstruct batch pin ownership from each surviving child's frozen payload. */
export function generationPinsNeededByRuns(runs: readonly RetainedRun[]) {
  const hashes: Record<GenerationAssetRole, Set<string>> = {
    input: new Set(),
    original: new Set(),
    output: new Set(),
    auxiliary: new Set(),
  };
  const uncertain = new Set<GenerationAssetRole>();
  const remember = (role: GenerationAssetRole, values: unknown) => {
    if (!Array.isArray(values)) {
      uncertain.add(role);
      return;
    }
    for (const value of values) {
      if (typeof value === "string" && isMediaHash(value)) {
        hashes[role].add(value);
      } else {
        uncertain.add(role);
      }
    }
  };
  for (const run of runs) {
    const assets = run.recipe?.assets ?? run.submission?.assets;
    remember("input", isRecord(assets) ? Object.values(assets) : undefined);
    remember("original", run.recipe?.originals ?? run.submission?.originals);

    if (run.sunoAudio?.takeSet) {
      remember(
        "auxiliary",
        run.sunoAudio.takeSet.slots.flatMap((slot) =>
          slot.status === "ready" ? [slot.media.assetId] : []
        )
      );
    }
    if (run.result?.kind !== "media") {
      continue;
    }
    remember("output", [run.result.hash]);
    const { candidates, segmentCutout } = run.result;
    if (run.recipe?.segmentImage === true) {
      if (isSegmentCutoutMedia(segmentCutout)) {
        remember("auxiliary", [segmentCutout.assetId]);
      } else {
        uncertain.add("auxiliary");
      }
    }
    if (candidates !== undefined && maskCandidatesValidator.Check(candidates)) {
      remember(
        "auxiliary",
        candidates.items.map(({ hash }) => hash)
      );
      continue;
    }
    const decoder = run.outputDecoder?.decoder;
    if (
      candidates !== undefined ||
      !isRecord(decoder) ||
      typeof decoder.id !== "string" ||
      decoder.id === "mask-candidates"
    ) {
      // A mask job can pin some candidates before it has a complete manifest.
      uncertain.add("auxiliary");
    }
  }
  return ({ hash, role }: GenerationAssetPin): boolean =>
    uncertain.has(role) || hashes[role].has(hash);
}
