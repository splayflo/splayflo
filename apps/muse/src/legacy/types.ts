import type {
  FlowRegistry,
  LocalFlowStorage,
  LockManagerLike,
  SyncedFlowStorage,
} from "@splayflo/flow";
import type { HostId, ModelSummary } from "@splayflo/models";

/** What a move reads of the canvases this browser kept before sync: Muse's `legacyStorage`. */
export type LegacyMoveSource = Pick<LocalFlowStorage, "canvases" | "legacy">;

/** What a move writes the canvases into: Muse's storage, the person's account. */
export type LegacyMoveTarget = Pick<
  SyncedFlowStorage,
  "account" | "canvases" | "deviceId" | "sync"
>;

/** The model catalog once it has loaded: what the legacy hydrate classifies by. */
export type LegacyMoveCatalog = {
  models: readonly ModelSummary[];
  defaultHost: HostId | undefined;
};

/** The canvas the move is on: `index` of `total`, from 1. */
export type LegacyMoveProgress = {
  index: number;
  total: number;
  name: string;
};

/**
 * What a move did: how many canvases are in the account now, and each one it
 * skipped (recorded in `legacySkipped`). `signingOut`: the move stopped at a
 * canvas the tab refused to adopt because a sign-out is under way; that
 * canvas and every one after it stay on this browser, neither moved nor
 * skipped.
 */
export type LegacyMoveSummary = {
  moved: number;
  skipped: { canvasId: string; name: string }[];
  signingOut: boolean;
};

/** What the question's screen gives a move. */
export type LegacyMoveOptions = {
  /** Muse's registry, which the adoption reads node kinds from. */
  registry: FlowRegistry<Record<string, unknown>>;
  /** Resolves once the model catalog has loaded; asked only for a canvas that is moved now. */
  catalog: () => Promise<LegacyMoveCatalog>;
  /** A canvas holds histories that cannot be read: true moves it without them. */
  confirmUnreadable: (canvas: {
    name: string;
    unreadable: number;
  }) => Promise<boolean>;
  /** Called before each canvas. */
  onProgress: (progress: LegacyMoveProgress) => void;
};

export type MoveLegacyCanvasesDeps = LegacyMoveOptions & {
  legacy: LegacyMoveSource;
  storage: LegacyMoveTarget;
  locks: LockManagerLike | null;
  now: () => number;
};

/**
 * The first sign-in question's state (sync spec §12, "The routes" and "The
 * question"): Muse's only reader of it. One per page: "Not now" and "Move"
 * hold for the page that pressed them.
 */
export type MuseLegacy = {
  /**
   * True when this browser's canvases from before sync hold one the
   * person's `legacySkipped` does not, the person has not answered "Not
   * mine", and neither "Not now" nor "Move" was pressed in this page.
   */
  pending: () => Promise<boolean>;
  /** True while this browser holds any canvas from before sync: the orb offers "Move this browser's canvases". */
  present: () => Promise<boolean>;
  /** "Not now": the question does not show again in this page. */
  notNow: () => void;
  /** "Not mine": never asked of this person on this browser again. */
  notMine: () => Promise<void>;
  /** "Move", from the question or the orb: every canvas from before sync, under `flow:legacy-move`. */
  move: (options: LegacyMoveOptions) => Promise<LegacyMoveSummary>;
};

export type MuseLegacyDeps = {
  /** Read only inside its functions. */
  legacy: () => LegacyMoveSource;
  /** Read only inside its functions. */
  storage: () => LegacyMoveTarget;
  locks: LockManagerLike | null;
  now: () => number;
};
