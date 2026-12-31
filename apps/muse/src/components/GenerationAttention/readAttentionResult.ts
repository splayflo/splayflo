import type { GenerationCommandSession, MediaRemote } from "@splayflo/flow";
import { MIME_EXTENSIONS, MODEL_MIME_EXTENSIONS } from "@splayflo/sync";
import type {
  GenerationRecovery,
  KnownGenerationObservation,
} from "@splayflo/wire";
import type { createMuseGenerationTransport } from "@/components/Flow/generation/createMuseGenerationTransport";
import type { GenerationAttentionEntry } from "@/components/Flow/generation/generationResourceReplies";

type Transport = ReturnType<typeof createMuseGenerationTransport>;
export type AttentionResult = {
  blob: Blob;
  name: string;
  text?: string;
  takePosition?: number;
};

export async function readAttentionBatch(
  read: Transport["read"],
  entry: GenerationAttentionEntry,
  session: GenerationCommandSession,
  signal: AbortSignal
): Promise<KnownGenerationObservation | GenerationRecovery | null> {
  const reply = await read({ session, signal, batchId: entry.batchId });
  if (
    signal.aborted ||
    reply.kind !== "reply" ||
    reply.value.status !== "existing"
  ) {
    return null;
  }
  const batch = reply.value;
  return (batch.outcome === "accepted" || batch.outcome === "recovery") &&
    batch.batchId === entry.batchId &&
    batch.runs.some(({ runId }) => runId === entry.runId)
    ? batch
    : null;
}

export async function readAttentionResult(
  transport: Pick<Transport, "read" | "text">,
  media: Pick<MediaRemote, "download">,
  entry: GenerationAttentionEntry,
  session: GenerationCommandSession,
  signal: AbortSignal,
  takePosition?: number
): Promise<AttentionResult | null> {
  const batch = await readAttentionBatch(
    transport.read,
    entry,
    session,
    signal
  );
  const run = batch?.runs.find(({ runId }) => runId === entry.runId);
  if (!run || signal.aborted) {
    return null;
  }
  if (takePosition !== undefined) {
    const take = entry.audioTakes?.slots.find(
      (slot) => slot.position === takePosition
    );
    if (batch?.target.kind !== "audio" || take?.status !== "ready") {
      return null;
    }
    const blob = await media.download(take.media.assetId, signal);
    return blob &&
      !signal.aborted &&
      blob.size === take.media.size &&
      blob.type === take.media.mime
      ? { blob, name: take.media.name, takePosition }
      : null;
  }
  if (run.notice !== "open") {
    return null;
  }
  if (batch?.target.kind === "text") {
    const reply = await transport.text({
      session,
      signal,
      batchId: entry.batchId,
      runId: entry.runId,
    });
    if (
      signal.aborted ||
      reply.kind !== "reply" ||
      reply.value.execution !== "succeeded" ||
      !reply.value.text.trim()
    ) {
      return null;
    }
    const { text } = reply.value;
    return {
      text,
      blob: new Blob([text], { type: "text/plain" }),
      name: `${entry.runId}.txt`,
    };
  }
  if (run.resultHash === undefined) {
    return null;
  }
  const blob = await media.download(run.resultHash, signal);
  if (!blob || signal.aborted) {
    return null;
  }
  const extension =
    Object.entries({ ...MIME_EXTENSIONS, ...MODEL_MIME_EXTENSIONS }).find(
      ([mime]) => mime === blob.type
    )?.[1] ?? "bin";
  return { blob, name: `${entry.runId}.${extension}` };
}
