import type {
  FlowRegistry,
  StorageTimers,
  SyncedFlowStorage,
} from "@splayflo/flow";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  toast,
} from "@splayflo/uikit";
import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { importCanvas } from "@/canvasImport/importCanvas";
import type {
  CanvasImportOutcome,
  CanvasImportQuestions,
  ImportReplaceOffer,
} from "@/canvasImport/types";
import { useLoadedCatalog } from "@/components/Flow/useLoadedCatalog";
import {
  DONT_IMPORT_LABEL,
  IMPORT_A_COPY_LABEL,
  IMPORT_COPY_ONLY_OPEN_TEXT,
  IMPORT_COPY_ONLY_SHARED_TEXT,
  IMPORT_COPY_ONLY_UNREADABLE_TEXT,
  IMPORT_FAILED_TEXT,
  IMPORT_INPUT_LABEL,
  IMPORT_MISSING_PREFIX,
  IMPORT_RECOVERY_TEXT,
  IMPORT_STOP_TEXT,
  IMPORT_TAKEN_TEXT,
  IMPORT_TAKEN_TITLE,
  IMPORT_WITHOUT_THEM_LABEL,
  IMPORT_WITHOUT_UNREADABLE_QUESTION,
  REPLACE_FROM_EXPORT_LABEL,
  REPLACE_IT_LABEL,
  STOP_RUNS_LABEL,
  STOP_RUNS_QUESTION,
} from "./constants";

type CanvasImportProps = {
  storage: SyncedFlowStorage;
  /** Muse's registry, which the canvas is prepared with. */
  registry: FlowRegistry<Record<string, unknown>>;
  /** The hidden input, which the orb's "Import canvas" clicks. */
  inputRef: React.Ref<HTMLInputElement>;
  /** Sends one cancel for a job a replaced canvas's ledgers hold. */
  cancelJob: (jobId: string) => Promise<unknown>;
  /** Opens the imported canvas. */
  onImported: (canvasId: string) => void;
  canImport?: () => boolean;
  takeImportIntent?: () =>
    | { forcePrivateCopy?: boolean; recoveryCanvasId?: string }
    | undefined;
  onRunningChange?: (running: boolean) => void;
};

type Question =
  | {
      kind: "replace-or-copy";
      offer: ImportReplaceOffer;
      answer: (choice: "replace" | "copy" | null) => void;
    }
  | {
      kind: "without-unreadable";
      name: string;
      unreadable: number;
      answer: (yes: boolean) => void;
    }
  | { kind: "stop-runs"; answer: (yes: boolean) => void };

/** The browser's timers, for the wait on an open canvas's close. */
const BROWSER_TIMERS: StorageTimers = {
  start: (run, ms) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

/** "<name>: N histories cannot be read." */
function unreadableLine(name: string, unreadable: number): string {
  return `${name}: ${unreadable} ${unreadable === 1 ? "history" : "histories"} cannot be read.`;
}

/** The toast an import that adopted the canvas raises. */
function sayImported(
  outcome: Extract<CanvasImportOutcome, { kind: "imported" }>
): void {
  const title =
    outcome.as === "deleted"
      ? `Imported ${outcome.name} as a copy: the canvas it was exported from was deleted.`
      : `Imported ${outcome.name}`;
  if (outcome.missing.length > 0) {
    toast.warning(title, {
      description: `${IMPORT_MISSING_PREFIX} ${outcome.missing.join(", ")}.`,
    });
  } else if (outcome.as === "deleted") {
    toast.info(title);
  } else {
    toast.success(title);
  }
}

/**
 * Import canvas (sync spec §12): the hidden `<input type="file" multiple
 * data-slot="canvas-import-input">` the orb's "Import canvas" clicks, and
 * the questions an import asks, each in a dialog: "Replace it" or "Import a
 * copy" for an id the account holds, "Import it without them?" for
 * histories that cannot be read, and "This canvas has runs in progress;
 * stop them and replace it?" before a Replace over job ledgers. Closing a
 * dialog answers no. It runs `importCanvas` once the person picks the files
 * (one import at a time), opens the imported canvas, and says how it ended.
 */
export function CanvasImport({
  storage,
  registry,
  inputRef,
  cancelJob,
  onImported,
  canImport,
  takeImportIntent,
  onRunningChange,
}: CanvasImportProps) {
  const catalog = useLoadedCatalog();
  const queryClient = useQueryClient();
  const [question, setQuestion] = React.useState<Question | null>(null);
  const running = React.useRef(false);

  const ask = React.useMemo<CanvasImportQuestions>(
    () => ({
      replaceOrCopy: (offer) =>
        new Promise((resolve) => {
          setQuestion({ kind: "replace-or-copy", offer, answer: resolve });
        }),
      withoutUnreadable: ({ name, unreadable }) =>
        new Promise((resolve) => {
          setQuestion({
            kind: "without-unreadable",
            name,
            unreadable,
            answer: resolve,
          });
        }),
      stopRuns: () =>
        new Promise((resolve) => {
          setQuestion({ kind: "stop-runs", answer: resolve });
        }),
    }),
    []
  );

  const answer = (reply: () => void) => {
    // The closing dialog still shows the answered question's buttons; a
    // press there must not clear the question the import asks next.
    if (question === null) {
      return;
    }
    setQuestion(null);
    reply();
  };

  const onFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Picking the same files again fires `change` again.
    event.target.value = "";
    if (files.length === 0 || running.current || canImport?.() === false) {
      return;
    }
    running.current = true;
    onRunningChange?.(true);
    const stored = new Map<string, Blob>();
    importCanvas(files, {
      onStoredAsset: (assetId, blob) => stored.set(assetId, blob),
      storage,
      registry,
      catalog,
      ask,
      cancelJob,
      newCanvasId: () => crypto.randomUUID(),
      now: () => Date.now(),
      timers: BROWSER_TIMERS,
      ...takeImportIntent?.(),
    })
      .then(
        async (outcome) => {
          if (outcome.kind === "imported") {
            // useAssetUrl caches a miss indefinitely. Stop any older read
            // before a late miss can overwrite the verified local bytes.
            for (const [assetId, blob] of stored) {
              const queryKey = ["asset", assetId];
              const cached = queryClient.getQueryState(queryKey);
              if (cached && !cached.data) {
                await queryClient.cancelQueries({ queryKey, exact: true });
                queryClient.setQueryData(queryKey, blob);
              }
            }
            onImported(outcome.canvasId);
            sayImported(outcome);
          } else if (outcome.kind === "stopped") {
            toast.error(
              outcome.reason === "unsupported-node"
                ? `Open this file in a version of Muse that supports the “${outcome.nodeKind}” card.`
                : IMPORT_STOP_TEXT[outcome.reason]
            );
          }
        },
        (error: unknown) => {
          console.warn("muse: the import failed", error);
          toast.error(IMPORT_FAILED_TEXT, {
            description: error instanceof Error ? error.message : String(error),
          });
        }
      )
      .finally(() => {
        running.current = false;
        onRunningChange?.(false);
      });
  };

  // The dialog fades out after its question is answered; its body keeps the
  // answered question until that exit ends, so it does not empty first.
  const [held, setHeld] = React.useState<Question | null>(null);
  if (question !== null && held !== question) {
    setHeld(question);
  }

  let content: React.ReactNode = null;
  if (held?.kind === "replace-or-copy") {
    const { offer } = held;
    content = (
      <>
        <DialogHeader>
          <DialogTitle>{IMPORT_TAKEN_TITLE}</DialogTitle>
          <DialogDescription>
            {offer.replace
              ? offer.recovery
                ? IMPORT_RECOVERY_TEXT
                : IMPORT_TAKEN_TEXT
              : offer.why === "open-elsewhere"
                ? IMPORT_COPY_ONLY_OPEN_TEXT
                : offer.why === "unreadable"
                  ? IMPORT_COPY_ONLY_UNREADABLE_TEXT
                  : offer.why === "shared"
                    ? IMPORT_COPY_ONLY_SHARED_TEXT
                    : IMPORT_STOP_TEXT[offer.why]}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => answer(() => held.answer(null))}
            type="button"
            variant="plain"
          >
            {DONT_IMPORT_LABEL}
          </Button>
          <Button
            onClick={() => answer(() => held.answer("copy"))}
            type="button"
            variant={offer.replace ? "outline" : "solid"}
          >
            {IMPORT_A_COPY_LABEL}
          </Button>
          {offer.replace ? (
            <Button
              onClick={() => answer(() => held.answer("replace"))}
              type="button"
            >
              {offer.recovery ? REPLACE_FROM_EXPORT_LABEL : REPLACE_IT_LABEL}
            </Button>
          ) : null}
        </DialogFooter>
      </>
    );
  } else if (held?.kind === "without-unreadable") {
    content = (
      <>
        <DialogHeader>
          <DialogTitle>{IMPORT_WITHOUT_UNREADABLE_QUESTION}</DialogTitle>
          <DialogDescription>
            {unreadableLine(held.name, held.unreadable)}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => answer(() => held.answer(false))}
            type="button"
            variant="plain"
          >
            {DONT_IMPORT_LABEL}
          </Button>
          <Button onClick={() => answer(() => held.answer(true))} type="button">
            {IMPORT_WITHOUT_THEM_LABEL}
          </Button>
        </DialogFooter>
      </>
    );
  } else if (held?.kind === "stop-runs") {
    content = (
      <>
        <DialogHeader>
          <DialogTitle>{STOP_RUNS_QUESTION}</DialogTitle>
        </DialogHeader>
        <DialogFooter>
          <Button
            onClick={() => answer(() => held.answer(false))}
            type="button"
            variant="plain"
          >
            {DONT_IMPORT_LABEL}
          </Button>
          <Button onClick={() => answer(() => held.answer(true))} type="button">
            {STOP_RUNS_LABEL}
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <input
        aria-label={IMPORT_INPUT_LABEL}
        className="hidden"
        data-slot="canvas-import-input"
        multiple
        onChange={onFiles}
        ref={inputRef}
        type="file"
      />
      <Dialog
        onOpenChange={(open) => {
          // Escape, the close button and a click outside answer no.
          if (!open && question !== null) {
            answer(() =>
              question.kind === "replace-or-copy"
                ? question.answer(null)
                : question.answer(false)
            );
          }
        }}
        open={question !== null}
      >
        <DialogContent
          // The stop-runs question is its title alone: no description to name.
          {...(held?.kind === "stop-runs"
            ? { "aria-describedby": undefined }
            : {})}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget && question === null) {
              setHeld(null);
            }
          }}
        >
          {content}
        </DialogContent>
      </Dialog>
    </>
  );
}
