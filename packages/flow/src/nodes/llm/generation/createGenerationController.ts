import { SEGMENT_IMAGE_MODEL } from "@splayflo/models/contracts/models/fal/sam3Image";
import { hasMeaningfulGenerationOutput } from "@splayflo/sync";
import {
  type GenerationAccepted,
  type GenerationAck,
  type GenerationTarget,
  generationDiagnosticMessage,
  isGenerationDiagnostic,
  MODEL3D_ADMISSION_FALLBACK,
  SEGMENT_IMAGE_ADMISSION_FALLBACK,
} from "@splayflo/wire";
import { selectedLlmHistoryVersion } from "@/llmHistory/selectedLlmHistoryVersion";
import type {
  FlowLlmHistoryRecord,
  FlowLlmHistoryVersion,
} from "@/llmHistory/types";
import type {
  GenerationCommandSession,
  GenerationIntent,
} from "@/storage/synced/types";
import { ABORTED_ERROR, type NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $modelCatalogRefresh } from "@/stores/modelCatalog";
import type { GenerationProjection } from "./readGenerationProjection";
import { type GenerationNodeTransport, sameGenerationTarget } from "./types";

export type GenerationRunOutcome = NodeRunOutcome & {
  /** The current generation projection presents and clears this notice. */
  fromFinalizedBatch?: true;
  fromFinalizedSegmentBatch?: true;
};

export type GenerationRunResult =
  | (Extract<GenerationRunOutcome, { ok: false }> & {
      error: string;
      reason?: "contract_changed";
    })
  | { ok: true; selected: FlowLlmHistoryVersion; warning?: string };

const ABORTED = {
  ok: false,
  error: ABORTED_ERROR,
} satisfies GenerationRunResult;

type Subscription = (listener: () => void) => () => void;
type Outbox = Awaited<ReturnType<GenerationNodeTransport["outbox"]>>;

export function createGenerationController(deps: {
  transport: GenerationNodeTransport;
  target: () => GenerationTarget | null;
  projection: () => GenerationProjection;
  history: () => FlowLlmHistoryRecord | null;
  onAccepted?: (batch: GenerationAccepted) => void;
  watchProjection: Subscription;
  watchHistory: Subscription;
}) {
  return {
    observe: ({
      intent,
      scope,
      outbox,
      signal,
    }: {
      intent: GenerationIntent;
      scope: GenerationCommandSession;
      outbox: Outbox;
      signal: AbortSignal;
    }): Promise<GenerationRunResult> =>
      new Promise((resolve) => {
        if (signal.aborted) {
          resolve(ABORTED);
          return;
        }
        let finished = false;
        let fetched: GenerationAccepted | null = null;
        let ended: GenerationRunResult | null = null;
        let requirementsRefreshed = false;
        let requestedRefusalDiagnostic = false;
        let cleanup: (() => void)[] = [];
        const reads = new AbortController();
        const readSignal = AbortSignal.any([signal, reads.signal]);
        const refreshRequirements = () => {
          if (!requirementsRefreshed) {
            requirementsRefreshed = true;
            $modelCatalogRefresh.set($modelCatalogRefresh.get() + 1);
          }
        };
        const finish = (result: GenerationRunResult) => {
          if (finished) {
            return;
          }
          finished = true;
          reads.abort();
          for (const unsubscribe of cleanup) {
            unsubscribe();
          }
          cleanup = [];
          if (
            !(signal.aborted || result.ok) &&
            result.reason === "contract_changed"
          ) {
            refreshRequirements();
          }
          resolve(signal.aborted ? ABORTED : result);
        };
        const abort = () => finish(ABORTED);
        const verified = () => {
          const state = deps.transport.$state.get();
          if (state.kind === "reconnecting") {
            return false;
          }
          if (
            state.kind !== "server" ||
            state.scope.personId !== scope.personId ||
            state.scope.world !== scope.world ||
            state.scope.storeId !== scope.storeId
          ) {
            abort();
            return false;
          }
          return !state.scope.signal.aborted;
        };
        const matches = (batch: GenerationAccepted) =>
          sameGenerationTarget(batch.target, intent) &&
          batch.runs.length === intent.children.length &&
          batch.runs.every(
            (run, index) =>
              run.runId === intent.children[index]?.runId &&
              run.launchIndex === index
          );
        const check = () => {
          if (finished || !verified()) {
            return;
          }
          const target = deps.target();
          if (
            signal.aborted ||
            target === null ||
            !sameGenerationTarget(target, intent)
          ) {
            abort();
            return;
          }
          if (ended !== null) {
            finish(ended);
            return;
          }
          const projection = deps.projection();
          if (projection.kind === "unrecognized") {
            finish({
              ok: false,
              error: "This generation is in read-only recovery.",
            });
            return;
          }
          if (
            projection.kind === "known" &&
            [projection.active, projection.finalized].some(
              (batch) =>
                batch?.batchId === intent.batchId &&
                "recovery" in batch &&
                sameGenerationTarget(batch.target, intent)
            )
          ) {
            finish({
              ok: false,
              error: "This generation is in read-only recovery.",
            });
            return;
          }
          if (
            projection.kind === "known" &&
            projection.active?.batchId === intent.batchId &&
            "acceptedStoreId" in projection.active &&
            projection.active.progress.phase === "stopping" &&
            matches(projection.active)
          ) {
            abort();
            return;
          }
          const synced =
            projection.kind === "known" ? projection.finalized : null;
          if (fetched !== null) {
            deps.onAccepted?.(fetched);
          }
          const batch = synced?.batchId === intent.batchId ? synced : fetched;
          if (
            !(batch && "acceptedStoreId" in batch) ||
            batch.progress.phase !== "finalized" ||
            !matches(batch)
          ) {
            return;
          }
          const { counts, runs } = batch;
          if (
            runs.some(({ diagnostic }) => diagnostic === "contract_changed")
          ) {
            refreshRequirements();
          }
          if (batch.progress.stopped === true) {
            abort();
            return;
          }
          if (counts.delivered === 0) {
            const diagnostic = runs.find(
              ({ diagnostic }) => diagnostic
            )?.diagnostic;
            const segmentImage = intent.children.some(
              ({ submission }) => submission.modelRef === SEGMENT_IMAGE_MODEL
            );
            finish({
              ok: false,
              error:
                batch.progress.outcome === "canceled"
                  ? ABORTED_ERROR
                  : isGenerationDiagnostic(diagnostic)
                    ? generationDiagnosticMessage(diagnostic)
                    : segmentImage
                      ? "This segmentation run did not deliver a mask."
                      : (diagnostic ?? "Generation produced no usable output"),
              ...(segmentImage ? { fromFinalizedSegmentBatch: true } : {}),
              ...(diagnostic === "contract_changed"
                ? { reason: diagnostic }
                : {}),
              fromFinalizedBatch: true,
            });
            return;
          }
          const cursor = batch.progress.cursor;
          if (cursor == null) {
            // Old projections and late attention deliveries may have no
            // committed selection to pass to the next node.
            abort();
            return;
          }
          const history = deps.history();
          if (history === null) {
            return;
          }
          const cursorRun = runs.find(({ runId }) => runId === cursor.runId);
          const receipt = cursorRun?.history;
          if (
            cursorRun?.delivery !== "delivered" ||
            receipt?.versionId !== cursor.runId
          ) {
            abort();
            return;
          }
          const marker = history.lastFinalizedGenerationCursor;
          if (marker === undefined || marker.number < receipt.number) {
            return;
          }
          if (
            marker.batchId !== batch.batchId ||
            marker.number !== receipt.number
          ) {
            abort();
            return;
          }
          const selected = selectedLlmHistoryVersion(history);
          // At this marker the cursor was committed. Later History changes may
          // remove siblings, move selection, or delete the selected result.
          if (
            history.selectedVersionId !== cursor.runId ||
            selected === null ||
            selected.id !== receipt.versionId ||
            selected.number !== receipt.number ||
            selected.batchId !== batch.batchId ||
            !hasMeaningfulGenerationOutput(selected) ||
            (intent.kind === "text"
              ? selected.media !== undefined
              : selected.media?.kind !== intent.kind ||
                (cursorRun.resultHash !== undefined &&
                  selected.media.assetId !== cursorRun.resultHash))
          ) {
            abort();
            return;
          }
          const failed = runs.length - counts.delivered;
          finish({
            ok: true,
            selected,
            ...(failed === 0
              ? {}
              : {
                  warning:
                    intent.kind === "text"
                      ? `${failed} of ${runs.length} runs failed`
                      : `${failed} of ${runs.length} ${intent.kind} runs did not complete`,
                }),
          });
        };
        const receive = (ack: GenerationAck, fromOutbox = false) => {
          if (finished || ack.batchId !== intent.batchId) {
            return;
          }
          const accepted =
            ack.status === "accepted" ||
            (ack.status === "existing" && ack.outcome === "accepted");
          const refused =
            ack.status === "refused" ||
            (ack.status === "existing" && ack.outcome === "refused");
          if (
            accepted &&
            matches(ack) &&
            (fetched === null || ack.revision >= fetched.revision)
          ) {
            fetched = ack;
            check();
          } else if (refused && sameGenerationTarget(ack.target, intent)) {
            const segmentImage = intent.children.some(
              ({ submission }) => submission.modelRef === SEGMENT_IMAGE_MODEL
            );
            if (
              (intent.kind === "model" || segmentImage) &&
              ack.reason === "invalid_submission"
            ) {
              const fallback = segmentImage
                ? SEGMENT_IMAGE_ADMISSION_FALLBACK
                : MODEL3D_ADMISSION_FALLBACK;
              if (!fromOutbox || requestedRefusalDiagnostic) {
                return;
              }
              requestedRefusalDiagnostic = true;
              const show = (message: string) => {
                if (!(finished || readSignal.aborted)) {
                  ended = { ok: false, error: message };
                  check();
                }
              };
              deps.transport
                .read({
                  session: scope,
                  batchId: ack.batchId,
                  signal: readSignal,
                })
                .then(
                  (reply) => {
                    const value = reply.kind === "reply" ? reply.value : null;
                    const found =
                      reply.kind === "reply" ? reply.diagnostic : undefined;
                    const matchesReceipt =
                      value?.status === "existing" &&
                      value.outcome === "refused" &&
                      value.reason === "invalid_submission" &&
                      value.batchId === ack.batchId &&
                      value.receipt === ack.receipt &&
                      value.digest === ack.digest &&
                      sameGenerationTarget(value.target, intent);
                    show(
                      matchesReceipt && isGenerationDiagnostic(found)
                        ? generationDiagnosticMessage(found)
                        : fallback
                    );
                  },
                  () => show(fallback)
                );
              return;
            }
            ended = {
              ok: false,
              error: `Generation was refused (${ack.reason})`,
              ...(ack.reason === "contract_changed"
                ? { reason: ack.reason }
                : {}),
            };
            check();
          } else if (
            ack.status === "existing" &&
            ack.outcome === "recovery" &&
            sameGenerationTarget(ack.target, intent)
          ) {
            ended = {
              ok: false,
              error: "This generation is in read-only recovery.",
            };
            check();
          } else if (
            (ack.status === "prevented" ||
              (ack.status === "existing" && ack.outcome === "prevented")) &&
            ack.runIds.length === intent.children.length &&
            intent.children.every(({ runId }) => ack.runIds.includes(runId))
          ) {
            ended = ABORTED;
            check();
          }
        };
        const inspectReceipt = async () => {
          const receipt = await outbox.receipt(scope.world, intent.batchId);
          if (receipt !== null && receipt.status !== "action") {
            receive(receipt, true);
          }
          if (!finished && receipt === null) {
            const rows = await outbox.list(scope.world);
            if (
              rows.some(
                ({ batchId, operation, lastDiagnostic, retryAt }) =>
                  batchId === intent.batchId &&
                  operation === "submit" &&
                  retryAt === null &&
                  (lastDiagnostic === "upgrade_required" ||
                    lastDiagnostic === "world_mismatch" ||
                    lastDiagnostic === "store_reset")
              )
            ) {
              abort();
            }
          }
        };
        cleanup = [
          deps.transport.$state.listen(check),
          deps.watchProjection(check),
          deps.watchHistory(check),
          outbox.onCommand((world) => {
            if (world === scope.world) {
              inspectReceipt().catch(() => undefined);
            }
          }),
          deps.transport.listen((event) => {
            if (
              event.scope.personId !== scope.personId ||
              event.scope.world !== scope.world ||
              event.scope.signal.aborted ||
              (event.type !== "open" &&
                (event.type !== "generation" ||
                  event.value.batchId !== intent.batchId))
            ) {
              return;
            }
            if (event.scope.storeId !== scope.storeId) {
              finish({
                ok: false,
                error: "The server store changed while observing generation.",
              });
              return;
            }
            inspectReceipt().catch(() => undefined);
            deps.transport
              .read({
                session: scope,
                batchId: intent.batchId,
                signal: readSignal,
              })
              .then(
                (reply) => {
                  if (reply.kind === "reply") {
                    receive(reply.value);
                  }
                },
                () => undefined
              );
          }),
        ];
        signal.addEventListener("abort", abort, { once: true });
        cleanup.push(() => signal.removeEventListener("abort", abort));
        inspectReceipt().catch(() => undefined);
        check();
      }),
  };
}
