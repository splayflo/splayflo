import {
  isMuseShellBuildId,
  isMuseShellObject,
  isMuseShellRevision,
} from "./museShellProtocol";

export const MUSE_UPDATE_TAB_MARKER = "museUpdateTab";
export const MUSE_UPDATE_ENTRY_KEY = "museUpdateEntry";
const STORAGE_PREFIX = "muse:update-tab:";

export type MusePendingLaunch = {
  attemptId: string;
  sourceBuildId: string;
  targetBuildId: string;
  liveRevision: number;
};

type CanvasEntry = {
  href: string;
  entryKey: string;
};

type PendingEntry = MusePendingLaunch &
  CanvasEntry & {
    usePrevious?: true;
    ready?: true;
  };

type AcceptedBuild = {
  attemptId: string;
  buildId: string;
  liveRevision: number;
};

type TabRecord = {
  marker: string;
  pending?: PendingEntry;
  accepted?: AcceptedBuild;
  currentEntry?: CanvasEntry;
};

export type MuseCurrentLaunch = CanvasEntry & { marker: string };

export type MuseTabSelection =
  | { marker: string; kind: "pending"; launch: PendingEntry }
  | { marker: string; kind: "accepted"; launch: AcceptedBuild };
export type MuseSelectionScope = "entry" | "tab";

type TabWindow = Pick<
  Window,
  "crypto" | "history" | "location" | "sessionStorage"
>;

function isPendingLaunch(value: unknown): value is MusePendingLaunch {
  return (
    isMuseShellObject(value) &&
    isMuseShellBuildId(value.attemptId) &&
    isMuseShellBuildId(value.sourceBuildId) &&
    isMuseShellBuildId(value.targetBuildId) &&
    value.sourceBuildId !== value.targetBuildId &&
    isMuseShellRevision(value.liveRevision)
  );
}

function isPendingEntry(value: unknown): value is PendingEntry {
  return (
    isMuseShellObject(value) &&
    typeof value.href === "string" &&
    typeof value.entryKey === "string" &&
    (value.usePrevious === undefined || value.usePrevious === true) &&
    (value.ready === undefined || value.ready === true) &&
    isPendingLaunch(value)
  );
}

function isCanvasEntry(value: unknown): value is CanvasEntry {
  return (
    isMuseShellObject(value) &&
    typeof value.href === "string" &&
    isMuseShellBuildId(value.entryKey)
  );
}

function isAcceptedBuild(value: unknown): value is AcceptedBuild {
  return (
    isMuseShellObject(value) &&
    isMuseShellBuildId(value.attemptId) &&
    isMuseShellBuildId(value.buildId) &&
    isMuseShellRevision(value.liveRevision)
  );
}

function historyEntry(tab: TabWindow) {
  const state: unknown = tab.history.state;
  if (!isMuseShellObject(state)) {
    return {};
  }
  const marker = state[MUSE_UPDATE_TAB_MARKER];
  const key = state[MUSE_UPDATE_ENTRY_KEY];
  return {
    marker: isMuseShellBuildId(marker) ? marker : undefined,
    key: isMuseShellBuildId(key) ? key : undefined,
  };
}

function readRecord(tab: TabWindow, marker: string): TabRecord | null {
  try {
    const raw = tab.sessionStorage.getItem(STORAGE_PREFIX + marker);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    if (
      isMuseShellObject(value) &&
      value.marker === marker &&
      (value.pending === undefined || isPendingEntry(value.pending)) &&
      (value.accepted === undefined || isAcceptedBuild(value.accepted)) &&
      (value.currentEntry === undefined || isCanvasEntry(value.currentEntry))
    ) {
      return {
        marker,
        pending: value.pending,
        accepted: value.accepted,
        currentEntry: value.currentEntry,
      };
    }
  } catch {
    // An unavailable store cannot establish a tab preference.
  }
  return null;
}

function writeRecord(tab: TabWindow, record: TabRecord): boolean {
  try {
    const key = STORAGE_PREFIX + record.marker;
    const encoded = JSON.stringify(record);
    tab.sessionStorage.setItem(key, encoded);
    return tab.sessionStorage.getItem(key) === encoded;
  } catch {
    return false;
  }
}

function currentRecord(tab: TabWindow) {
  const { marker, key } = historyEntry(tab);
  const record = marker === undefined ? null : readRecord(tab, marker);
  return { record, key };
}

function pendingAppliesToEntry(
  pending: PendingEntry | undefined,
  key: string | undefined,
  href: string
): pending is PendingEntry {
  return (
    key !== undefined &&
    pending !== undefined &&
    (pending.ready === true ||
      (pending.entryKey === key && pending.href === href))
  );
}

export function readMuseUpdateTab(
  tab: TabWindow = window
): MuseTabSelection | null {
  const { record, key } = currentRecord(tab);
  if (!record) {
    return null;
  }
  const { pending, accepted, marker } = record;
  if (pendingAppliesToEntry(pending, key, tab.location.href)) {
    return { marker, kind: "pending", launch: pending };
  }
  return accepted ? { marker, kind: "accepted", launch: accepted } : null;
}

/** Bootstrap owns this single write, before TanStack starts managing history. */
export function initializeMuseUpdateTab(
  tab: TabWindow = window
): string | undefined {
  const prior: unknown = tab.history.state;
  const { record, key } = currentRecord(tab);
  const state = isMuseShellObject(prior) ? prior : {};
  const routerKey = state.__TSR_key ?? state.key;
  if (record && key && typeof routerKey === "string") {
    return record.marker;
  }
  try {
    const marker = record?.marker ?? tab.crypto.randomUUID();
    if (!(record || writeRecord(tab, { marker }))) {
      return;
    }
    const entryKey = key ?? tab.crypto.randomUUID();
    // TanStack replaces the entire initial entry when it has no key.
    tab.history.replaceState(
      {
        ...state,
        key: state.key ?? routerKey ?? entryKey,
        __TSR_key: routerKey ?? entryKey,
        __TSR_index: state.__TSR_index ?? 0,
        [MUSE_UPDATE_TAB_MARKER]: marker,
        [MUSE_UPDATE_ENTRY_KEY]: entryKey,
      },
      ""
    );
    const verified = historyEntry(tab);
    if (verified.marker === marker && verified.key === entryKey) {
      return marker;
    }
  } catch {
    // The ordinary app still opens if history writes are blocked.
  }
}

/** Commit after the worker reserves both builds, immediately before reload. */
export function commitMusePendingLaunch(
  pending: MusePendingLaunch,
  expectedHref: string,
  tab: TabWindow = window
): boolean {
  const { record, key } = currentRecord(tab);
  if (
    !(key && record && isPendingLaunch(pending)) ||
    record.pending !== undefined ||
    tab.location.href !== expectedHref
  ) {
    return false;
  }
  return writeRecord(tab, {
    marker: record.marker,
    accepted: record.accepted,
    pending: { ...pending, href: expectedHref, entryKey: key },
  });
}

/** Cancel only the intent written by an unsuccessful handoff from this tab. */
export function discardMusePendingLaunch(
  attemptId: string,
  tab: TabWindow = window
): void {
  const { record } = currentRecord(tab);
  if (record?.pending?.attemptId === attemptId) {
    writeRecord(tab, { marker: record.marker, accepted: record.accepted });
  }
}

export function selectedMuseBuild(selection: MuseTabSelection): AcceptedBuild {
  if (selection.kind === "accepted") {
    return selection.launch;
  }
  const { attemptId, liveRevision, sourceBuildId, targetBuildId, usePrevious } =
    selection.launch;
  return {
    attemptId,
    buildId: usePrevious ? sourceBuildId : targetBuildId,
    liveRevision,
  };
}

function matchingRecord(
  selection: MuseTabSelection,
  tab: TabWindow,
  scope: MuseSelectionScope = "entry"
): TabRecord | null {
  const { record, key } = currentRecord(tab);
  if (record?.marker !== selection.marker) {
    return null;
  }
  const { pending, accepted } = record;
  const pendingApplies = pendingAppliesToEntry(pending, key, tab.location.href);
  if (selection.kind === "pending") {
    const wanted = selection.launch;
    return pending &&
      (scope === "tab" || pendingApplies) &&
      pending.attemptId === wanted.attemptId &&
      pending.sourceBuildId === wanted.sourceBuildId &&
      pending.targetBuildId === wanted.targetBuildId &&
      pending.liveRevision === wanted.liveRevision &&
      pending.usePrevious === wanted.usePrevious &&
      pending.entryKey === wanted.entryKey &&
      pending.href === wanted.href
      ? record
      : null;
  }
  const wanted = selection.launch;
  return accepted &&
    !(scope === "tab" ? pending : pendingApplies) &&
    accepted.attemptId === wanted.attemptId &&
    accepted.buildId === wanted.buildId &&
    accepted.liveRevision === wanted.liveRevision
    ? record
    : null;
}

export function hasMuseTabSelection(
  selection: MuseTabSelection,
  scope: MuseSelectionScope,
  tab: TabWindow = window
): boolean {
  return matchingRecord(selection, tab, scope) !== null;
}

export function markMusePendingLaunchReady(
  selection: Extract<MuseTabSelection, { kind: "pending" }>,
  tab: TabWindow = window
): void {
  const record = matchingRecord(selection, tab);
  if (record?.pending && !record.pending.ready) {
    // The first canvas settled. A refresh can now resume on another entry
    // of this tab while the worker still holds the exact pending token.
    writeRecord(tab, {
      ...record,
      pending: { ...record.pending, ready: true },
    });
  }
}

export function settleMusePendingLaunch(
  selection: Extract<MuseTabSelection, { kind: "pending" }>,
  tab: TabWindow = window
): boolean {
  const record = matchingRecord(selection, tab, "tab");
  return (
    record !== null &&
    writeRecord(tab, {
      marker: record.marker,
      accepted: selectedMuseBuild(selection),
    })
  );
}

export function selectPreviousMuseBuild(
  selection: MuseTabSelection,
  tab: TabWindow = window
): boolean {
  const record = matchingRecord(selection, tab);
  const { key } = historyEntry(tab);
  return (
    selection.kind === "pending" &&
    record !== null &&
    key !== undefined &&
    writeRecord(tab, {
      ...record,
      pending: {
        ...selection.launch,
        usePrevious: true,
        ready: undefined,
        href: tab.location.href,
        entryKey: key,
      },
    })
  );
}

/** Clear the build preference, preserving only this entry's first canvas. */
export function continueMuseCurrentLaunch(
  selection: MuseTabSelection,
  scope: MuseSelectionScope = "entry",
  tab: TabWindow = window
): boolean {
  const record = matchingRecord(selection, tab, scope);
  const { key } = historyEntry(tab);
  return (
    record !== null &&
    key !== undefined &&
    writeRecord(tab, {
      marker: record.marker,
      currentEntry: { href: tab.location.href, entryKey: key },
    })
  );
}

export function readMuseCurrentLaunch(
  tab: TabWindow = window
): MuseCurrentLaunch | null {
  const { record, key } = currentRecord(tab);
  const entry = record?.currentEntry;
  return record && entry?.entryKey === key && entry?.href === tab.location.href
    ? { marker: record.marker, ...entry }
    : null;
}

export function settleMuseCurrentLaunch(
  launch: MuseCurrentLaunch,
  tab: TabWindow = window
): void {
  const current = readMuseCurrentLaunch(tab);
  if (
    current?.marker === launch.marker &&
    current.entryKey === launch.entryKey &&
    current.href === launch.href
  ) {
    writeRecord(tab, { marker: current.marker });
  }
}
