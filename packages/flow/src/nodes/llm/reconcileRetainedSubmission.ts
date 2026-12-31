import { canonicalizeJson } from "@splayflo/models";
import type { AcceptedProvenance, SubmissionInput } from "@splayflo/wire";
import { withAcceptedProvenance } from "@/llmHistory/withAcceptedProvenance";
import type { MediaJobAdapter } from "./types";
import type { PersistedVideoContext } from "./video/types";

/** Recover server authority before a retained image recipe may enter history. */
export async function reconcileRetainedSubmission(
  jobId: string,
  context: PersistedVideoContext,
  adapter: Pick<MediaJobAdapter, "status">
): Promise<
  { ok: true; context: PersistedVideoContext } | { ok: false; error: string }
> {
  const gen = context.gen;
  const request = gen?.request;
  if (!(gen && request)) {
    return { ok: false, error: "The frozen operation request is unavailable" };
  }
  const unavailable =
    "Accepted operation details are unavailable; check this job again";
  let outcome: Awaited<ReturnType<MediaJobAdapter["status"]>>;
  try {
    outcome = await adapter.status(jobId);
  } catch {
    return { ok: false, error: unavailable };
  }
  if (!(outcome.ok && outcome.status.accepted)) {
    return { ok: false, error: unavailable };
  }
  const accepted = outcome.status.accepted;
  const manifest = request.manifest;
  const mismatch = {
    ok: false,
    error: "Accepted operation details do not match the frozen request",
  } satisfies { ok: false; error: string };
  if (
    accepted.modelRef !== manifest.modelRef ||
    accepted.operationId !== manifest.operationId ||
    canonicalizeJson(accepted.contract) !==
      canonicalizeJson(manifest.contract) ||
    accepted.output.datatype !== manifest.outputModality ||
    canonicalizeJson(accepted.settings) !== canonicalizeJson(manifest.settings)
  ) {
    return mismatch;
  }
  const inputs: (Omit<
    Extract<SubmissionInput, { kind: "image" }>,
    "fileIndex"
  > & { fileSha256: string })[] = [];
  const acceptedInputs: AcceptedProvenance["inputs"][number][] = [];
  for (const input of manifest.inputs) {
    if (input.kind !== "image") {
      return mismatch;
    }
    const asset = request.assets.find(
      (item) => item.fileIndex === input.fileIndex
    );
    if (!(asset && /^[a-f0-9]{64}$/.test(asset.ref.assetId))) {
      return mismatch;
    }
    const { fileIndex: _fileIndex, ...use } = input;
    inputs.push({ ...use, fileSha256: `sha256:${asset.ref.assetId}` });
    acceptedInputs.push({
      inputKey: input.inputKey,
      role: input.role,
      sha256: `sha256:${asset.ref.assetId}`,
    });
  }
  if (canonicalizeJson(accepted.inputs) !== canonicalizeJson(acceptedInputs)) {
    return mismatch;
  }
  const bytes = new TextEncoder().encode(
    canonicalizeJson({ ...manifest, inputs })
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  if (accepted.requestDigest !== `sha256:${hex}`) {
    return mismatch;
  }
  return {
    ok: true,
    context: { ...context, gen: withAcceptedProvenance(gen, accepted) },
  };
}
