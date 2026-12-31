import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { inspectSubmissionFiles } from "@/core/llm/contracts/inspectSubmissionFiles";
import type { RemoteVideoPort } from "@/core/llm/video/types";
import {
  SEGMENT_MAX_PIXELS,
  validSegmentSize,
} from "@/domains/muse/generation/segmentImage/segmentRaster";
import { createKeyedLock } from "@/domains/muse/media/createKeyedLock";
import type { MediaStore } from "@/domains/muse/media/types";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { fsyncPath } from "@/utils/fsyncPath";
import { sniffImageMime } from "@/utils/sniffImageMime";
import {
  type MaskCandidatesOutcome,
  maskCandidatesValidator,
  type StoredMaskCandidates,
} from "./maskCandidatesSchema";

const locks = createKeyedLock();

async function inspectSegmentMask(bytes: Uint8Array) {
  if (sniffImageMime(bytes) !== "image/png") {
    return undefined;
  }
  try {
    const { width, height } = await new Bun.Image(bytes, {
      maxPixels: SEGMENT_MAX_PIXELS,
      autoOrient: false,
    }).metadata();
    return validSegmentSize(width, height)
      ? {
          width,
          height,
          mime: "image/png",
          sha256: `sha256:${new Bun.CryptoHasher("sha256").update(bytes).digest("hex")}`,
        }
      : undefined;
  } catch {
    return undefined;
  }
}

async function inspectGuidedMask(item: {
  bytes: Uint8Array;
  mediaType: string;
}) {
  const checked = await inspectSubmissionFiles(
    {
      inputs: [
        { kind: "image", inputKey: "mask", role: "sourceImage", fileIndex: 0 },
      ],
    },
    [new Blob([Uint8Array.from(item.bytes)], { type: item.mediaType })]
  );
  return checked.ok ? checked.files.get(0) : undefined;
}

/** Called only after ownership or from trusted job materialization; existing upstream GETs only. */
export async function persistMaskCandidates(deps: {
  row: VideoJobRow;
  port: RemoteVideoPort;
  media: MediaStore;
  dir: string;
  signal: AbortSignal;
  retain?: (hash: string) => Promise<boolean>;
  expected?: StoredMaskCandidates;
  segmentPrimaryHash?: string;
}): Promise<MaskCandidatesOutcome> {
  return locks.run(`${deps.dir}:${deps.row.id}`, async () => {
    const { row, port, media, segmentPrimaryHash } = deps;
    const accepted = parseAcceptedProvenance(row.acceptedProvenance);
    if (
      !(row.ownerId && accepted) ||
      accepted.output.decoder.id !== "mask-candidates" ||
      !row.upstreamJobId ||
      !port.candidates
    ) {
      return {
        ok: false,
        code: "unsupported",
        error: "This job has no mask collection",
      };
    }
    const path = join(deps.dir, "mask-candidates", `${row.id}.json`);
    try {
      const cached: unknown = JSON.parse(await readFile(path, "utf8"));
      const decoded = maskCandidatesValidator.safeParse(cached);
      if (
        decoded.success &&
        (!deps.expected || isDeepStrictEqual(decoded.data, deps.expected)) &&
        (segmentPrimaryHash === undefined ||
          (decoded.data.items.length === 1 &&
            decoded.data.items[0]?.hash === segmentPrimaryHash))
      ) {
        const hashes = decoded.data.items.map((item) => item.hash);
        const holders = await media.holders(hashes);
        const readable = await media.readable(hashes);
        if (
          hashes.every(
            (hash) =>
              readable.has(hash) &&
              holders.get(hash)?.includes(row.ownerId ?? "")
          ) &&
          (!deps.retain ||
            (await Promise.all([...new Set(hashes)].map(deps.retain))).every(
              Boolean
            ))
        ) {
          return { ok: true, candidates: decoded.data };
        }
      }
    } catch {
      // Missing/corrupt metadata is recovered by reading the same upstream job.
    }
    const source = accepted.media.find((m) =>
      accepted.inputs.some(
        (i) => i.role === "sourceImage" && i.sha256 === m.sha256
      )
    );
    if (!source) {
      return {
        ok: false,
        code: "unsupported",
        error: "Mask job has no source identity",
      };
    }
    const result = await port.candidates(
      row.upstreamJobId,
      deps.signal,
      accepted.output,
      accepted.segmentationGuidance,
      segmentPrimaryHash === undefined ? undefined : "segment-image"
    );
    if (!result.ok) {
      return {
        ok: false,
        code:
          segmentPrimaryHash !== undefined && result.code === "failed"
            ? "unsupported"
            : "retryable",
        error: result.error,
      };
    }
    if (result.items.length > (segmentPrimaryHash !== undefined ? 1 : 32)) {
      return {
        ok: false,
        code: "unsupported",
        error: "Too many mask candidates",
      };
    }
    const verified: {
      item: StoredMaskCandidates["items"][number];
      bytes: Uint8Array;
    }[] = [];
    for (const item of result.items) {
      const facts =
        segmentPrimaryHash !== undefined
          ? await inspectSegmentMask(item.bytes)
          : await inspectGuidedMask(item);
      if (
        !facts ||
        facts.mime !== "image/png" ||
        facts.width !== source.width ||
        facts.height !== source.height
      ) {
        return {
          ok: false,
          code: "unsupported",
          error:
            "Returned mask is not a source-resolution PNG; no resizing was applied",
        };
      }
      const hash = facts.sha256.slice("sha256:".length);
      if (segmentPrimaryHash !== undefined && hash !== segmentPrimaryHash) {
        return {
          ok: false,
          code: "unsupported",
          error: "Returned mask does not match the retained primary mask",
        };
      }
      verified.push({
        bytes: item.bytes,
        item: {
          index: item.index,
          hash,
          width: facts.width,
          height: facts.height,
          ...(item.score === undefined ? {} : { score: item.score }),
          ...(item.box === undefined ? {} : { box: [...item.box] }),
        },
      });
    }
    const candidates = {
      version: 1,
      items: verified.map(({ item }) => item),
    } satisfies StoredMaskCandidates;
    if (deps.expected && !isDeepStrictEqual(candidates, deps.expected)) {
      return {
        ok: false,
        code: "retryable",
        error: "Returned masks do not match the retained result",
      };
    }
    for (const {
      item: { hash },
      bytes,
    } of verified) {
      const stored = await media.put(
        row.ownerId,
        hash,
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        })
      );
      if (!stored.ok) {
        return {
          ok: false,
          code: "retryable",
          error: `Could not retain mask: ${stored.code}`,
        };
      }
      if (deps.retain && !(await deps.retain(hash))) {
        return {
          ok: false,
          code: "retryable",
          error: "Could not pin the retained mask",
        };
      }
    }
    await mkdir(join(deps.dir, "mask-candidates"), { recursive: true });
    const temp = `${path}.${crypto.randomUUID()}.part`;
    await writeFile(temp, JSON.stringify(candidates));
    await fsyncPath(temp);
    await rename(temp, path);
    await fsyncPath(join(deps.dir, "mask-candidates"));
    return { ok: true, candidates };
  });
}
