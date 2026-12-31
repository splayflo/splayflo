import type {
  FlowCanvasSnapshot,
  FlowRegistry,
  RawHistoryRecords,
  StorageTimers,
  SyncedFlowStorage,
} from "@splayflo/flow";
import type { LoadedCatalog } from "@/components/Flow/useLoadedCatalog";

/** A media file the manifest lists, matched to one of the picked files by name. */
export type CanvasImportFile = {
  assetId: string;
  /** The type the exporting browser stored the blob with. */
  type: string;
  file: File;
};

/** What `readCanvasImport` made of the picked files. */
export type CanvasImportRead =
  | {
      kind: "read";
      /** The id the export was made under: the records' `canvasId`, and the id kept when the account lacks it. */
      canvasId: string;
      name: string | null;
      snapshot: FlowCanvasSnapshot;
      /** The manifest's history records, keyed by node id. */
      records: RawHistoryRecords;
      files: CanvasImportFile[];
      /**
       * Media the import goes on without: each file the manifest lists that
       * was not picked, by file name, then each asset the exporting browser
       * did not hold (the manifest's own `missing`), by asset id.
       */
      missing: string[];
    }
  | { kind: "refused"; reason: "no-manifest" }
  | { kind: "refused"; reason: "unreadable"; detail: string };

/**
 * Why an import stopped before it adopted anything, each said by its own
 * words (`components/CanvasImport/constants.ts`):
 * - `not-current`: the list or the canvas is not current ("Importing needs a
 *   connection");
 * - `unsaved`: `idle()` failed ("Your last change is not saved yet");
 * - `no-manifest`, `unreadable-export`: the picked files hold no export this
 *   build reads;
 * - `open-elsewhere`, `unreadable-canvas`, `deleted`: a Replace the person
 *   chose that another tab, an unreadable copy or a deletion stopped after
 *   the question;
 * - `still-closing`: the canvas open in this tab did not close within
 *   `CLOSE_WAIT_MS`;
 * - `signing-out`: this tab turned inert under a sign-out.
 */
export type CanvasImportStop =
  | "baseline-mismatch"
  | "recovery-export"
  | "replacement-completed"
  | "replacement-invalid"
  | "replacement-too-large"
  | "replacement-pending"
  | "shared"
  | "generation-active"
  | "not-current"
  | "unsaved"
  | "no-manifest"
  | "unreadable-export"
  | "open-elsewhere"
  | "unreadable-canvas"
  | "deleted"
  | "still-closing"
  | "signing-out";

/** How an import ended. */
export type CanvasImportOutcome =
  | {
      kind: "imported";
      canvasId: string;
      name: string;
      /**
       * `id`: under the export's id, new or replaced; `copy`: a copy the
       * person chose; `deleted`: a copy, because the account deleted the
       * export's id.
       */
      as: "id" | "copy" | "deleted";
      missing: string[];
    }
  | { kind: "stopped"; reason: CanvasImportStop }
  | { kind: "stopped"; reason: "unsupported-node"; nodeKind: string }
  /** The person said no to a question, or closed it. */
  | { kind: "dropped" };

/** The storage an import reads and writes: Muse's synced kind. */
export type CanvasImportStorage = Pick<
  SyncedFlowStorage,
  "canvases" | "deviceId" | "idle" | "media" | "sync"
>;

/**
 * The question for an export whose id the account holds: Replace and Copy,
 * or only Copy (`replace` false), with why only a copy can be imported.
 */
export type ImportReplaceOffer =
  | { replace: true; recovery?: boolean }
  | {
      replace: false;
      why:
        | "open-elsewhere"
        | "unreadable"
        | "shared"
        | "baseline-mismatch"
        | "replacement-pending";
    };

/** The import's questions; each answers once the person has. */
export type CanvasImportQuestions = {
  /** "Replace it" or "Import a copy"; null when the person closed the question. */
  replaceOrCopy: (
    offer: ImportReplaceOffer
  ) => Promise<"replace" | "copy" | null>;
  /** "<name>: N histories cannot be read. Import it without them?" (sync spec §7). */
  withoutUnreadable: (canvas: {
    name: string;
    unreadable: number;
  }) => Promise<boolean>;
  /** "This canvas has runs in progress; stop them and replace it?" (sync spec §12). */
  stopRuns: () => Promise<boolean>;
};

export type ImportCanvasDeps = {
  /** A picked file matched its manifest hash. Only publish it after adoption succeeds. */
  onStoredAsset?: (assetId: string, blob: Blob) => void;
  forcePrivateCopy?: boolean;
  recoveryCanvasId?: string;
  storage: CanvasImportStorage;
  registry: FlowRegistry<Record<string, unknown>>;
  /** The model catalog, once loaded (`useLoadedCatalog`). */
  catalog: () => Promise<LoadedCatalog>;
  ask: CanvasImportQuestions;
  /** Sends one cancel for a job (the generative adapter's `jobs.cancel`). */
  cancelJob: (jobId: string) => Promise<unknown>;
  /** A copy's canvas id. */
  newCanvasId: () => string;
  now: () => number;
  /** The clock of the wait for an open canvas to close (`CLOSE_WAIT_MS`). */
  timers: StorageTimers;
};

/** What `chooseImportId` decided. */
export type ImportIdChoice =
  | { kind: "keep" }
  | { kind: "replace" }
  | { kind: "copy"; canvasId: string; deleted: boolean }
  | {
      kind: "stopped";
      reason:
        | "generation-active"
        | "not-current"
        | "unsaved"
        | "replacement-completed"
        | "replacement-invalid"
        | "replacement-too-large";
    }
  | { kind: "dropped" };

export type ChooseImportIdDeps = {
  storage: {
    canvases: Pick<SyncedFlowStorage["canvases"], "replaceRefusal">;
    sync: Pick<SyncedFlowStorage["sync"], "probeCanvas">;
  };
  /** The export's id. */
  canvasId: string;
  /** Whether the account's current list holds the export's id. */
  listed: boolean;
  replaceOrCopy: CanvasImportQuestions["replaceOrCopy"];
  newCanvasId: () => string;
};
